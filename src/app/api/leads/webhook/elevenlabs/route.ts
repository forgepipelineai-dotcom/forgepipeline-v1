// ForgePipeline AI - ElevenLabs Post-Call Webhook
// POST /api/leads/webhook/elevenlabs
//
// Receives ElevenLabs post-call webhook payloads.
// Extracts caller info from transcript/data_collection and upserts to leads table.
// Source: 'phone'

import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// ─── Types (ElevenLabs post-call webhook schema) ──────────────────────────────

interface ELTranscriptItem {
  role: 'agent' | 'user';
  message: string;
  time_in_call_secs?: number;
}

interface ELConversation {
  conversation_id?: string;
  agent_id?: string;
  status?: string;
  call_duration_secs?: number;
  metadata?: Record<string, unknown>;
  transcript?: ELTranscriptItem[];
  analysis?: {
    transcript_summary?: string;
    evaluation_criteria_results?: Record<string, unknown>;
    data_collection_results?: Record<string, {
      value?: string | null;
      rationale?: string | null;
    }>;
  };
  conversation_initiation_client_data?: {
    dynamic_variables?: Record<string, unknown>;
    conversation_config_override?: Record<string, unknown>;
  };
}

interface ELWebhookPayload {
  event_type?: string;
  event_timestamp?: number;
  data?: ELConversation;
  // some webhooks send conversation at top level
  conversation_id?: string;
  agent_id?: string;
  transcript?: ELTranscriptItem[];
  analysis?: ELConversation['analysis'];
  metadata?: Record<string, unknown>;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function dcVal(results: Record<string, { value?: string | null }> | undefined, key: string): string | null {
  if (!results) return null;
  const entry = results[key];
  if (!entry) return null;
  return entry.value?.trim() || null;
}

function normalizePhone(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  if (digits.length !== 10) return null;
  return `+1${digits}`;
}

function normalizeEmail(raw: string | null): string | null {
  if (!raw) return null;
  const e = raw.trim().toLowerCase();
  return /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(e) ? e : null;
}

function extractFromTranscript(transcript: ELTranscriptItem[] | undefined): {
  name?: string;
  phone?: string;
  email?: string;
} {
  if (!transcript) return {};
  const result: { name?: string; phone?: string; email?: string } = {};
  const userLines = transcript.filter((t) => t.role === 'user').map((t) => t.message);

  for (const line of userLines) {
    // Name extraction
    if (!result.name) {
      const m = line.match(/(?:i[' ]?m|my name is|this is|it[' ]?s)\s+([A-Z][a-zA-Z '-]{2,40})/i);
      if (m) result.name = m[1].trim();
      else if (/^[A-Z][a-z]+ [A-Z][a-z]+$/.test(line.trim()) && line.trim().length < 50) {
        result.name = line.trim();
      }
    }
    // Phone extraction
    if (!result.phone) {
      const m = line.match(/\b(\d[\d\s\-().]{7,16}\d)\b/);
      if (m) result.phone = m[1];
    }
    // Email extraction
    if (!result.email) {
      const m = line.match(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/);
      if (m) result.email = m[0];
    }
  }
  return result;
}

// ─── Upsert (same logic as inbound route) ────────────────────────────────────

async function upsertLead(data: {
  source: string;
  name?: string | null;
  phone_e164?: string | null;
  email?: string | null;
  need?: string | null;
  notes?: string | null;
}): Promise<string | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let leadId: string | null = null;

    if (data.phone_e164) {
      const r = await client.query('SELECT id FROM leads WHERE phone_e164 = $1 LIMIT 1', [data.phone_e164]);
      if (r.rows.length > 0) leadId = r.rows[0].id;
    }
    if (!leadId && data.email) {
      const r = await client.query('SELECT id FROM leads WHERE lower(email) = $1 LIMIT 1', [data.email]);
      if (r.rows.length > 0) leadId = r.rows[0].id;
    }

    if (leadId) {
      await client.query(
        `UPDATE leads SET
           updated_at = NOW(),
           name       = COALESCE(NULLIF(name, ''),       $2),
           phone_e164 = COALESCE(NULLIF(phone_e164, ''), $3),
           email      = COALESCE(NULLIF(email, ''),      $4),
           need       = COALESCE(NULLIF(need, ''),       $5),
           notes      = COALESCE(NULLIF(notes, ''),      $6)
         WHERE id = $1`,
        [leadId, data.name || null, data.phone_e164 || null, data.email || null, data.need || null, data.notes || null]
      );
    } else {
      const r = await client.query(
        `INSERT INTO leads (source, name, phone_e164, email, need, notes, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'new')
         RETURNING id`,
        [data.source, data.name || null, data.phone_e164 || null, data.email || null, data.need || null, data.notes || null]
      );
      leadId = r.rows[0].id;
    }

    await client.query('COMMIT');
    return leadId;
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[elevenlabs webhook] upsert error:', err);
    return null;
  } finally {
    client.release();
  }
}

// ─── POST /api/leads/webhook/elevenlabs ───────────────────────────────────────

export async function POST(req: NextRequest) {
  let body: ELWebhookPayload;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  // Normalize: handle both top-level and nested .data payload structures
  const conv: ELConversation = body.data ?? {
    conversation_id: body.conversation_id,
    agent_id: body.agent_id,
    transcript: body.transcript,
    analysis: body.analysis,
    metadata: body.metadata,
  };

  const dcResults = conv.analysis?.data_collection_results;
  const transcript = conv.transcript;
  const summary = conv.analysis?.transcript_summary;

  // Extract from data_collection_results first, fall back to transcript scan
  let name: string | null = dcVal(dcResults, 'full_name') || dcVal(dcResults, 'name') || null;
  let phoneRaw: string | null = dcVal(dcResults, 'phone') || dcVal(dcResults, 'phone_number') || null;
  let email: string | null = dcVal(dcResults, 'email') || null;
  let need: string | null = dcVal(dcResults, 'primary_need') || dcVal(dcResults, 'need') || null;

  if (!name || !phoneRaw || !email) {
    const extracted = extractFromTranscript(transcript);
    if (!name && extracted.name) name = extracted.name;
    if (!phoneRaw && extracted.phone) phoneRaw = extracted.phone;
    if (!email && extracted.email) email = extracted.email;
  }

  const phone_e164 = normalizePhone(phoneRaw);
  const normalEmail = normalizeEmail(email);

  // Need at least one contact identifier to upsert
  if (!phone_e164 && !normalEmail) {
    console.warn('[elevenlabs webhook] No phone or email extracted -- skipping upsert', {
      conversation_id: conv.conversation_id,
    });
    return NextResponse.json({ ok: true, skipped: 'no_contact_info' });
  }

  const notes = summary ? `ElevenLabs summary: ${summary}` : null;

  const leadId = await upsertLead({
    source: 'phone',
    name,
    phone_e164,
    email: normalEmail,
    need,
    notes,
  });

  if (leadId) {
    try {
      await pool.query(
        'INSERT INTO lead_events (lead_id, source, raw) VALUES ($1, $2, $3)',
        [leadId, 'elevenlabs_webhook', JSON.stringify(body)]
      );
    } catch (err) {
      console.error('[elevenlabs webhook] logEvent error (non-fatal):', err);
    }
  }

  return NextResponse.json({ ok: true, lead_id: leadId });
}
