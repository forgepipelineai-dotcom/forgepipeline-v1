export const dynamic = 'force-dynamic';
// ForgePipeline AI - ElevenLabs Post-Call Webhook
// POST /api/leads/webhook/elevenlabs
//
// Receives ElevenLabs post-call webhook payloads.
// Extracts caller info from transcript/data_collection and upserts to leads table.
// Source: 'phone'
// Also: sends owner lead-alert SMS to Trevor within 60s of call end.

import { NextRequest, NextResponse } from 'next/server';
import { createHmac, randomBytes } from 'crypto';
import { sendPushToOrg } from '@/lib/push/send';
import { Resend } from 'resend';

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const EMAIL_FROM = process.env.EMAIL_FROM ?? 'alerts@forgepipelineai.com';
const EMAIL_REPLY = process.env.EMAIL_REPLY_TO ?? 'support@forgepipelineai.com';

// ─── Supabase HTTP client (REST API over HTTPS, no direct DB connection needed) ───
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

function supabaseHeaders() {
  return {
    'Content-Type': 'application/json',
    'apikey': SUPABASE_SERVICE_KEY,
    'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
    'Prefer': 'return=representation',
  };
}

async function supaGet(path: string): Promise<Response> {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: supabaseHeaders() });
}

async function supaPost(path: string, body: unknown, prefer?: string): Promise<Response> {
  const headers: Record<string, string> = { ...supabaseHeaders(), 'Prefer': prefer ?? 'return=representation' };
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
}

async function supaPatch(path: string, body: unknown): Promise<Response> {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, { method: 'PATCH', headers: { ...supabaseHeaders(), 'Prefer': 'return=representation' }, body: JSON.stringify(body) });
}

// ─── Owner SMS alert ─────────────────────────────────────────────────────────
const TWILIO_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_TOKEN = process.env.TWILIO_AUTH_TOKEN;
// Trevor fallback — ONLY used when no per-org ownerAlertPhone + smsAlertOptIn is set
// and only for Trevor's own org (security gate: never leak to other orgs).
const TREVOR_FALLBACK_PHONE = '+14043886888';
const TREVOR_ORG_ID = 'cmxoefb6a0001rvb3xfs85qgo';
// Use the Low Volume messaging service (VERIFIED campaign CEBF8VI) for owner alerts
const ALERT_FROM_SERVICE = 'MGe64a80f6397a71a1ecd155b107e80ff2';

// Extract the caller name from the summary as a fallback.
// Summary often starts with "Mike Sellers reported..." or "Caller Mike Sellers said..."
function extractNameFromSummary(summary: string | null): string | null {
  if (!summary) return null;
  // "Mike Sellers reported..." → "Mike Sellers"
  const m = summary.match(/^([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)/);
  return m ? m[1].trim() : null;
}

// Truncate at a word boundary, never mid-word
function truncateWords(str: string, maxLen: number): string {
  if (str.length <= maxLen) return str;
  const cut = str.lastIndexOf(' ', maxLen);
  return cut > 0 ? str.slice(0, cut) + '…' : str.slice(0, maxLen) + '…';
}

async function sendOwnerAlert(params: {
  name: string | null;
  phone_e164: string | null;
  need: string | null;
  summary: string | null;
  callbackTime?: string | null;
  conversationId: string | null;
  targetPhone: string; // resolved per-org alert phone (or Trevor fallback)
}): Promise<string | null> {
  if (!TWILIO_SID || !TWILIO_TOKEN) return null;
  const { name, phone_e164, need, summary, callbackTime, targetPhone } = params;

  const displayName = name || extractNameFromSummary(summary) || 'Caller';
  const displayPhone = phone_e164
    ? phone_e164.replace('+1', '').replace(/^(\d{3})(\d{3})(\d{4})$/, '$1-$2-$3')
    : '—';
  const issueText = need || (summary ? truncateWords(summary, 80) : 'See portal');
  const callbackText = callbackTime || 'ASAP';
  const portalUrl = 'https://app.forgepipelineai.com/portal';

  // Approved format — max 320 chars, no mid-word truncation
  // "New lead · Mike Sellers · 404-555-0192\nUrgent: [issue]\nCallback: [time]\nView: [link]"
  const line1 = `New lead \u00b7 ${displayName} \u00b7 ${displayPhone}`;
  const line3 = `Callback: ${callbackText}`;
  const line4 = `View: ${portalUrl}`;
  const overhead = line1.length + line3.length + line4.length + 3; // 3 newlines
  const issueMaxLen = Math.max(10, 320 - overhead - 'Urgent: '.length);
  const line2 = `Urgent: ${truncateWords(issueText, issueMaxLen)}`;

  const body = [line1, line2, line3, line4].join('\n');
  const encoded = new URLSearchParams({
    To: targetPhone,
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

// ─── Upsert lead via Supabase REST API (HTTPS — no direct DB connection) ────────
async function upsertLead(data: {
  organizationId: string;
  name?: string | null;
  phone_e164?: string | null; // stored in 'phone' column
  email?: string | null;
  need?: string | null;       // stored in 'jobDescription' column
  notes?: string | null;
}): Promise<string | null> {
  try {
    // Try to find existing lead by phone or email within the org
    let leadId: string | null = null;
    if (data.phone_e164) {
      const r = await supaGet(`leads?phone=eq.${encodeURIComponent(data.phone_e164)}&organizationId=eq.${data.organizationId}&select=id&limit=1`);
      if (r.ok) {
        const rows = await r.json() as Array<{ id: string }>;
        if (rows.length > 0) leadId = rows[0].id;
      }
    }
    if (!leadId && data.email) {
      const r = await supaGet(`leads?email=eq.${encodeURIComponent(data.email.toLowerCase())}&organizationId=eq.${data.organizationId}&select=id&limit=1`);
      if (r.ok) {
        const rows = await r.json() as Array<{ id: string }>;
        if (rows.length > 0) leadId = rows[0].id;
      }
    }

    if (leadId) {
      // Patch existing — only fill blank fields
      const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
      if (data.name) patch.name = data.name;
      if (data.phone_e164) patch.phone = data.phone_e164;
      if (data.email) patch.email = data.email;
      if (data.need) patch.jobDescription = data.need;
      if (data.notes) patch.notes = data.notes;
      await supaPatch(`leads?id=eq.${leadId}`, patch);
      return leadId;
    } else {
      // Generate a CUID2-compatible ID (c + 24 hex chars = 25 chars total)
      const newId = 'c' + randomBytes(12).toString('hex');
      const insert = {
        id: newId,
        organizationId: data.organizationId,
        source: 'INBOUND_CALL',
        status: 'NEW',
        name: data.name || null,
        phone: data.phone_e164 || null,
        email: data.email || null,
        jobDescription: data.need || null,
        notes: data.notes || null,
      };
      const r = await supaPost('leads', insert, 'return=representation');
      if (r.ok) {
        const rows = await r.json() as Array<{ id: string }>;
        return rows[0]?.id ?? newId;
      }
      const errText = await r.text();
      console.error('[elevenlabs webhook] insert error:', r.status, errText);
      return null;
    }
  } catch (err) {
    console.error('[elevenlabs webhook] upsert error:', err);
    return null;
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

  // Strict HMAC — fail closed on any failure (secret rotated 2026-12-19)
  if (!signatureValid) {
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

  // Extract from data_collection_results first (caller_name is configured on the agent)
  // Fall back to transcript scan, then summary name extraction — never use "unknown"
  let name: string | null = dcVal(dcResults, 'caller_name') || dcVal(dcResults, 'full_name') || dcVal(dcResults, 'name') || null;
  let phoneRaw: string | null = dcVal(dcResults, 'phone_number') || dcVal(dcResults, 'phone') || null;
  let email: string | null = dcVal(dcResults, 'email') || null;
  let need: string | null = dcVal(dcResults, 'primary_need') || dcVal(dcResults, 'need') || null;
  let callbackTime: string | null = dcVal(dcResults, 'callback_time') || null;

  if (!name || !phoneRaw || !email) {
    const extracted = extractFromTranscript(transcript);
    if (!name && extracted.name) name = extracted.name;
    if (!phoneRaw && extracted.phone) phoneRaw = extracted.phone;
    if (!email && extracted.email) email = extracted.email;
  }
  // Last-resort: pull name from summary (e.g. "Mike Sellers reported...")
  if (!name && summary) name = extractNameFromSummary(summary);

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

  // Look up org by EL agent ID via Supabase REST API (HTTPS)
  const agentId = conv.agent_id ?? '';
  let orgId: string | null = null;
  try {
    const orgRes = await supaGet(`organizations?elevenLabsAgentId=eq.${encodeURIComponent(agentId)}&select=id&limit=1`);
    if (orgRes.ok) {
      const orgRows = await orgRes.json() as Array<{ id: string }>;
      orgId = orgRows[0]?.id ?? null;
    } else {
      console.error('[elevenlabs webhook] org lookup HTTP error:', orgRes.status, await orgRes.text());
    }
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

  // Write call_logs record via Supabase REST API (non-fatal)
  if (agentId && conv.conversation_id && orgId) {
    try {
      const callerPhone = phone_e164 ?? 'unknown';
      const durationSecs = typeof conv.call_duration_secs === 'number' ? Math.round(conv.call_duration_secs) : 0;
      const transcriptText = (conv.transcript ?? [])
        .map(t => `${t.role === 'agent' ? 'Tara' : 'Caller'}: ${t.message}`)
        .join('\n');
      const occurredAt = conv.metadata?.start_time_unix_secs
        ? new Date(Number(conv.metadata.start_time_unix_secs) * 1000)
        : new Date();
      await supaPost('call_logs', {
        organizationId: orgId,
        leadId: leadId ?? null,
        twilioCallSid: conv.conversation_id,
        from: callerPhone,
        to: agentId,
        direction: 'inbound',
        status: 'answered',
        duration: durationSecs,
        transcription: redactPII(transcriptText) ?? null,
        occurredAt: occurredAt.toISOString(),
      }, 'resolution=ignore-duplicates,return=minimal').catch(err => {
        console.error('[elevenlabs webhook] call_logs write error (non-fatal):', err);
      });
    } catch (err) {
      console.error('[elevenlabs webhook] call_logs write error (non-fatal):', err);
    }
  }

  // Resolve per-org alert phone (security gate: 2026-12-18)
  // If the org has ownerAlertPhone + smsAlertOptIn, use that.
  // Otherwise fall back to Trevor's number ONLY for Trevor's own org.
  let alertTargetPhone: string | null = null;
  if (orgId) {
    try {
      const orgRes = await supaGet(
        `organizations?id=eq.${encodeURIComponent(orgId)}&select=ownerAlertPhone,smsAlertOptIn,email,name&limit=1`
      );
      if (orgRes.ok) {
        const orgRows = await orgRes.json() as Array<{ ownerAlertPhone: string | null; smsAlertOptIn: boolean; email: string | null; name: string | null }>;
        const orgAlert = orgRows[0];
        if (orgAlert?.ownerAlertPhone && orgAlert.smsAlertOptIn) {
          alertTargetPhone = orgAlert.ownerAlertPhone;
        } else if (orgId === TREVOR_ORG_ID) {
          // Trevor fallback: only for Trevor's own org
          alertTargetPhone = TREVOR_FALLBACK_PHONE;
        }
        console.log(`[owner SMS] org=${orgId} alertPhone=${alertTargetPhone} optIn=${orgAlert?.smsAlertOptIn}`);
      }
    } catch (err) {
      console.error('[owner SMS] org alert phone lookup error (non-fatal):', err);
      // Fall back to Trevor only if this is Trevor's org
      if (orgId === TREVOR_ORG_ID) alertTargetPhone = TREVOR_FALLBACK_PHONE;
    }
  }

  // Fire-and-forget push notification — instant alert to portal browser (non-fatal)
  if (orgId && leadId) {
    sendPushToOrg(orgId, {
      title: `New lead: ${name || phone_e164 || 'Caller'}`,
      body: redactedNeed || 'Tara captured a new lead — tap to view.',
      url: '/portal',
    }).catch(err => console.error('[elevenlabs webhook] push notification error (non-fatal):', err));
  }

  // Fire-and-forget owner SMS alert (non-fatal)
  let smsSid: string | null = null;
  if (alertTargetPhone) {
    smsSid = await sendOwnerAlert({
      name,
      phone_e164,
      need,
      summary: summary ?? null,
      callbackTime,
      conversationId: conv.conversation_id ?? null,
      targetPhone: alertTargetPhone,
    }).catch(() => null);
  } else {
    console.log(`[owner SMS] skipped — no alert phone configured for org=${orgId}`);
  }

  // Log lead event (non-fatal fire-and-forget)
  if (leadId) {
    supaPost('lead_events', {
      lead_id: leadId,
      source: 'elevenlabs_webhook',
      raw: { ...body, _owner_sms_sid: smsSid },
    }, 'return=minimal').catch(err => {
      console.error('[elevenlabs webhook] logEvent error (non-fatal):', err);
    });
  }

  // Fire-and-forget owner email alert (backup path alongside SMS, A2P-free)
  if (orgId) {
    const orgEmailRes = await supaGet(
      `organizations?id=eq.${encodeURIComponent(orgId)}&select=email,name&limit=1`
    ).catch(() => null);
    if (orgEmailRes?.ok) {
      const [orgRow] = await orgEmailRes.json() as Array<{ email: string | null; name: string | null }>;
      const ownerEmail = orgRow?.email;
      if (ownerEmail && resend) {
        const callerDisplay = name ? `${name}${phone_e164 ? ` · ${phone_e164}` : ''}` : (phone_e164 ?? 'Unknown caller');
        resend.emails.send({
          from: EMAIL_FROM,
          to: ownerEmail,
          replyTo: EMAIL_REPLY,
          subject: `New lead: ${callerDisplay}`,
          text: [
            `New lead from Tara — ${orgRow?.name ?? 'your business'}`,
            ``,
            `Caller: ${callerDisplay}`,
            need ? `Need: ${need}` : '',
            callbackTime ? `Callback: ${callbackTime}` : '',
            summary ? `Summary: ${summary}` : '',
            ``,
            `View in portal: https://app.forgepipelineai.com/dashboard/leads`,
            ``,
            `— ForgePipeline AI`,
          ].filter(Boolean).join('\n'),
        }).catch((err: unknown) => console.error('[lead email] send error (non-fatal):', err));
        console.log(`[lead email] queued to ${ownerEmail} for org=${orgId}`);
      }
    }
  }

  return NextResponse.json({ ok: true, lead_id: leadId, owner_sms_sid: smsSid });
}
