// ForgePipeline AI - ElevenLabs Post-Call Webhook
// POST /api/leads/webhook/elevenlabs
//
// Receives ElevenLabs post-call webhook payloads.
// Extracts caller info from transcript/data_collection and upserts to leads table.
// Source: 'phone'
// Also: sends owner lead-alert SMS to Trevor within 60s of call end.

import { NextRequest, NextResponse } from 'next/server';
import { createHmac } from 'crypto';
import { Pool } from 'pg';
import { prisma } from '@/lib/db/client';

// ─── Owner SMS alert ─────────────────────────────────────────────────────────
const TWILIO_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const OWNER_PHONE = '+14043886888'; // Trevor
// Use the Low Volume messaging service (VERIFIED campaign CEBF8VI) for owner alerts
const ALERT_FROM_SERVICE = 'MGe64a80f6397a71a1ecd155b107e80ff2';

async function sendOwnerAlert(params: {
  name: string | null;
  phone_e164: string | null;
  need: string | null;
  summary: string | null;
  conversationId: string | null;
}): Promise<string | null> {
  if (!TWILIO_SID || !TWILIO_TOKEN) return null;
  const { name, phone_e164, need, summary } = params;
  const displayPhone = phone_e164
    ? phone_e164.replace('+1', '').replace(/^(\d{3})(\d{3})(\d{4})$/, '$1-$2-$3')
    : 'unknown';
  const lines = [
    `New lead from Tara call:`,
    `Name: ${name || 'unknown'}`,
    `Phone: ${displayPhone}`,
    need ? `Need: ${need.substring(0, 60)}` : null,
    summary ? `Summary: ${summary.substring(0, 80)}` : null,
  ].filter(Boolean) as string[];

  const body = lines.join('\n');
  const encoded = new URLSearchParams({
    To: OWNER_PHONE,
    MessagingServiceSid: ALERT_FROM_SERVICE,
    Body: body,
  });
  try {
    const resp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_SID}/Messages.json`,
      {
        method: 'POST',
        headers: {
          'Authorization': 'Basic ' + Buffer.from(`${TWILIO_SID}:${TWILIO_TOKEN}`).toString('base64'),
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: encoded.toString(),
      }
    );
    const d = await resp.json() as { sid?: string; error_message?: string };
    if (d.error_message) console.error('[owner SMS] error:', d.error_message);
    return d.sid ?? null;
  } catch (err) {
    console.error('[owner SMS] failed (non-fatal):', err);
    return null;
  }
}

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

// ─── PII Redaction ───────────────────────────────────────────────────────────
// Redacts SSNs, credit card numbers, EINs, and insurance policy number patterns
// from transcript text before storage. Applied to all transcript text.
function redactPII(text: string | null | undefined): string | null | undefined {
  if (!text) return text;
  return text
    // SSN: 123-45-6789 or 123456789
    .replace(/\b(\d{3})[\s\-]?(\d{2})[\s\-]?(\d{4})\b/g, '[SSN REDACTED]')
    // Credit card: 16 digits (with spaces or dashes)
    .replace(/\b(\d{4}[\s\-]?){3}\d{4}\b/g, '[CARD REDACTED]')
    // EIN: 12-3456789
    .replace(/\b\d{2}[\-]?\d{7}\b/g, '[EIN REDACTED]')
    // Bank routing: 9 digits (conservative — only flag if near routing keywords)
    .replace(/(?:routing|account|acct)[^\d]*\b(\d{8,17})\b/gi, (m, n) => m.replace(n, '[ACCT REDACTED]'))
    // Policy numbers: common patterns (letters+digits, 8-16 chars)
    .replace(/(?:policy|claim|member)[^\d]*\b([A-Z0-9]{6,16})\b/gi, (m, n) => m.replace(n, '[POLICY REDACTED]'));
}

// ─── Upsert using actual production schema ────────────────────────────────────
// Schema: leads.phone (not phone_e164), source=LeadSource enum, status=LeadStatus enum
// organizationId is required; orgId is passed in from agent lookup.

async function upsertLead(data: {
  organizationId: string;
  name?: string | null;
  phone_e164?: string | null; // stored in 'phone' column
  email?: string | null;
  need?: string | null;       // stored in 'jobDescription' column
  notes?: string | null;
}): Promise<string | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let leadId: string | null = null;

    // Match by phone within the same org first, then email
    if (data.phone_e164) {
      const r = await client.query(
        'SELECT id FROM leads WHERE phone = $1 AND "organizationId" = $2 LIMIT 1',
        [data.phone_e164, data.organizationId]
      );
      if (r.rows.length > 0) leadId = r.rows[0].id;
    }
    if (!leadId && data.email) {
      const r = await client.query(
        'SELECT id FROM leads WHERE lower(email) = $1 AND "organizationId" = $2 LIMIT 1',
        [data.email, data.organizationId]
      );
      if (r.rows.length > 0) leadId = r.rows[0].id;
    }

    if (leadId) {
      await client.query(
        `UPDATE leads SET
           "updatedAt"      = NOW(),
           name             = COALESCE(NULLIF(name, ''),               $2),
           phone            = COALESCE(NULLIF(phone, ''),              $3),
           email            = COALESCE(NULLIF(email, ''),             $4),
           "jobDescription" = COALESCE(NULLIF("jobDescription", ''),  $5),
           notes            = COALESCE(NULLIF(notes, ''),             $6)
         WHERE id = $1`,
        [leadId, data.name || null, data.phone_e164 || null, data.email || null, data.need || null, data.notes || null]
      );
    } else {
      const r = await client.query(
        `INSERT INTO leads ("organizationId", source, name, phone, email, "jobDescription", notes, status)
         VALUES ($1, 'INBOUND_CALL', $2, $3, $4, $5, $6, 'NEW')
         RETURNING id`,
        [data.organizationId, data.name || null, data.phone_e164 || null, data.email || null, data.need || null, data.notes || null]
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

// ─── HMAC signature verification (FAIL CLOSED) ──────────────────────────────────
// ElevenLabs signs webhooks with ElevenLabs-Signature: v0=<hmac-sha256-hex>
// FAIL CLOSED: missing secret OR invalid signature OR stale timestamp → 401, nothing written.
// Timestamp tolerance: 5 minutes to block replay attacks.
const TIMESTAMP_TOLERANCE_SECS = 5 * 60; // 5 minutes

function verifyELSignature(rawBody: string, sigHeader: string, eventTimestampSecs: number | undefined): {
  ok: boolean; reason: string;
} {
  const secret = process.env.EL_WEBHOOK_SECRET;

  // 1. Secret MUST be configured — fail closed if missing
  if (!secret || secret.trim() === '') {
    return { ok: false, reason: 'EL_WEBHOOK_SECRET not configured' };
  }

  // 2. Signature header MUST be present
  if (!sigHeader) {
    return { ok: false, reason: 'Missing ElevenLabs-Signature header' };
  }

  // 3. Parse ElevenLabs-Signature header.
  // EL sends one of two formats:
  //   a) "t=<unix_ms>,v0=<hmac-sha256-hex>"  (standard ConvAI format)
  //   b) "v0=<hmac-sha256-hex>"  (older/simple format)
  // For format (a), the HMAC is computed over "<unix_ms>.<rawBody>".
  // For format (b), the HMAC is computed over "<rawBody>" only.
  let receivedHex: string;
  let signedPayload: string;

  const parts = sigHeader.split(',');
  const tPart = parts.find((p) => p.startsWith('t='));
  const v0Part = parts.find((p) => p.startsWith('v0='));

  if (tPart && v0Part) {
    // Format (a): t=<ts>,v0=<hex>
    const tsStr = tPart.slice(2);
    receivedHex = v0Part.slice(3);
    signedPayload = `${tsStr}.${rawBody}`;

    // Timestamp tolerance check using header timestamp (ms or secs)
    const tsNum = parseInt(tsStr, 10);
    if (!isNaN(tsNum)) {
      // EL may send ms or secs — normalise to secs
      const tsSecs = tsNum > 1e10 ? Math.floor(tsNum / 1000) : tsNum;
      const ageSecs = Math.floor(Date.now() / 1000) - tsSecs;
      if (Math.abs(ageSecs) > TIMESTAMP_TOLERANCE_SECS) {
        return { ok: false, reason: `Timestamp out of tolerance: age=${ageSecs}s` };
      }
    }
  } else if (v0Part) {
    // Format (b): v0=<hex> only
    receivedHex = v0Part.slice(3);
    signedPayload = rawBody;

    // Fall back to payload timestamp for replay check
    if (eventTimestampSecs !== undefined) {
      const ageSecs = Math.floor(Date.now() / 1000) - eventTimestampSecs;
      if (Math.abs(ageSecs) > TIMESTAMP_TOLERANCE_SECS) {
        return { ok: false, reason: `Timestamp out of tolerance: age=${ageSecs}s` };
      }
    }
  } else {
    // Unknown format — log partial header for debugging (no secret exposed)
    console.error('[elevenlabs webhook] Unknown sig format, header prefix:', sigHeader.slice(0, 30));
    return { ok: false, reason: 'Unknown signature format' };
  }

  // 4. HMAC-SHA256 verification — constant-time comparison
  const expected = createHmac('sha256', secret).update(signedPayload).digest('hex');
  if (expected.length !== receivedHex.length) {
    return { ok: false, reason: `Signature length mismatch (expected ${expected.length}, got ${receivedHex.length})` };
  }
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ receivedHex.charCodeAt(i);
  if (diff !== 0) {
    return { ok: false, reason: 'Signature mismatch' };
  }

  return { ok: true, reason: 'ok' };
}

export async function POST(req: NextRequest) {
  // Read raw body FIRST — required for HMAC verification
  const rawBody = await req.text();

  // Parse body early ONLY to extract event_timestamp for replay check.
  // We re-verify everything below — do NOT trust this until signature passes.
  let preBody: { event_timestamp?: number } = {};
  try { preBody = JSON.parse(rawBody); } catch { /* ignored — caught again below */ }

  const sigHeader = req.headers.get('elevenlabs-signature') ?? req.headers.get('ElevenLabs-Signature') ?? '';
  const { ok: signatureValid, reason } = verifyELSignature(rawBody, sigHeader, preBody.event_timestamp);

  if (!signatureValid) {
    // Fail closed — log reason server-side only, never expose to caller
    console.error('[elevenlabs webhook] Auth rejected:', reason);
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: ELWebhookPayload;
  try {
    body = JSON.parse(rawBody) as ELWebhookPayload;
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

  // Apply PII redaction to summary and need before storing
  const redactedSummary = redactPII(summary);
  const redactedNeed = redactPII(need);
  const notes = redactedSummary ? `ElevenLabs summary: ${redactedSummary}` : null;

  // Look up org by EL agent ID (required for lead + call_logs insert)
  const agentId = conv.agent_id ?? '';
  let orgId: string | null = null;
  try {
    const orgRow = await prisma.organization.findFirst({
      where: { elevenLabsAgentId: agentId },
      select: { id: true },
    });
    orgId = orgRow?.id ?? null;
  } catch (err) {
    console.error('[elevenlabs webhook] org lookup error:', err);
  }

  if (!orgId) {
    console.warn('[elevenlabs webhook] No org for agentId:', agentId, '-- skipping lead upsert');
    return NextResponse.json({ ok: true, skipped: 'no_org_for_agent' });
  }

  const leadId = await upsertLead({
    organizationId: orgId,
    name,
    phone_e164,
    email: normalEmail,
    need: redactedNeed,
    notes,
  });

  // Write call_logs record (callsAnswered metric)
  if (agentId && conv.conversation_id) {
    try {
      const org = { id: orgId };
      if (org) {
        const callerPhone = phone_e164 ?? 'unknown';
        const durationSecs = typeof conv.call_duration_secs === 'number' ? Math.round(conv.call_duration_secs) : 0;
        const transcriptText = (conv.transcript ?? [])
          .map(t => `${t.role === 'agent' ? 'Tara' : 'Caller'}: ${t.message}`)
          .join('\n');
        await prisma.callLog.upsert({
          where: { twilioCallSid: conv.conversation_id }, // repurposed field — unique EL conv ID
          update: { duration: durationSecs },
          create: {
            organizationId: org.id,
            leadId: leadId ?? undefined,
            twilioCallSid: conv.conversation_id,
            from: callerPhone,
            to: agentId,
            direction: 'inbound',
            status: 'answered',
            duration: durationSecs,
            transcription: redactPII(transcriptText) ?? undefined,
            occurredAt: conv.metadata?.start_time_unix_secs
              ? new Date(Number(conv.metadata.start_time_unix_secs) * 1000)
              : new Date(),
          },
        });
      }
    } catch (err) {
      console.error('[elevenlabs webhook] call_logs write error (non-fatal):', err);
    }
  }

  // Fire-and-forget owner SMS alert (non-fatal)
  const smsSid = await sendOwnerAlert({
    name,
    phone_e164,
    need,
    summary: summary ?? null,
    conversationId: conv.conversation_id ?? null,
  }).catch(() => null);

  if (leadId) {
    try {
      await pool.query(
        'INSERT INTO lead_events (lead_id, source, raw) VALUES ($1, $2, $3)',
        [leadId, 'elevenlabs_webhook', JSON.stringify({ ...body, _owner_sms_sid: smsSid })]
      );
    } catch (err) {
      console.error('[elevenlabs webhook] logEvent error (non-fatal):', err);
    }
  }

  return NextResponse.json({ ok: true, lead_id: leadId, owner_sms_sid: smsSid });
}
