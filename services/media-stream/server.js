'use strict';

require('dotenv').config();

const https = require('https');
const express = require('express');
const { WebSocketServer } = require('ws');
const http = require('http');

const { DeepgramClient }         = require('./lib/deepgram-client');
const { streamReply }            = require('./lib/openai-client');
const { ElevenLabsSession, generateGreeting } = require('./lib/elevenlabs-client');
const { buildSystemPrompt }      = require('./lib/prompt');
const { Session }                = require('./lib/session');

const TWILIO_ACCOUNT_SID   = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN    = process.env.TWILIO_AUTH_TOKEN;
const TELEGRAM_BOT_TOKEN   = process.env.TELEGRAM_BOT_TOKEN;  // set in Railway env
const TELEGRAM_CHAT_ID     = '5995590724';
const HOOK_SECRET          = 'forgepipeline-hook-2026';
const TWILIO_FROM_NUMBER   = '+14709703015';
const PCS_FROM_NUMBER      = '+14047774006';  // PCS 404 number (ElevenLabs + Trevor SMS bridge)
const PCS_ORG_ID           = 'cmwxb9hqp0000mkhcg134171p';
const APP_URL_BASE         = process.env.APP_URL || 'https://app.forgepipelineai.com';
const INTERNAL_SECRET      = process.env.WEBHOOK_SECRET || 'forgepipeline-hook-2026';
const CAL_BOOKING_URL      = 'https://cal.com/trevorgreen/30min';
const CAL_API_KEY          = process.env.CAL_API_KEY || 'cal_live_ecaf789f1bb925fda338309e70ab9c7a';
const CAL_EVENT_TYPE_ID    = 8138799;
const CAL_API_VERSION      = '2024-06-14';

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// Request logger
app.use((req, res, next) => {
  console.log(`[HTTP] ${req.method} ${req.path} host=${req.headers.host} ua=${req.headers['user-agent']?.substring(0,40)}`);
  next();
});

// ── Helper: send Telegram message ───────────────────────────────────────────
function sendTelegram(text) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text });
    const options = {
      hostname: 'api.telegram.org',
      path: `/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    };
    const req = https.request(options, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve(JSON.parse(d)); } catch { resolve({ ok: false, raw: d }); }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ── Helper: send Telegram with optional force_reply ────────────────────────────
function sendTelegramMsg(text, opts = {}) {
  return new Promise((resolve, reject) => {
    const payload = { chat_id: TELEGRAM_CHAT_ID, text, parse_mode: 'HTML', ...opts };
    const body = JSON.stringify(payload);
    const options = {
      hostname: 'api.telegram.org',
      path: `/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    };
    const req = https.request(options, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch { resolve({ ok: false, raw: d }); } });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ── PCS SMS bridge state ─────────────────────────────────────────────────────
// Maps Telegram message_id → { from, contactName, is_new_number, leadId }
const pcsReplyMap = new Map();
// Set of phone numbers we have already texted (first-contact tracking)
const pcsTouchedNumbers = new Set();
// Store up to 500 entries; evict oldest when full
function storePcsReply(msgId, data) {
  if (pcsReplyMap.size >= 500) {
    const firstKey = pcsReplyMap.keys().next().value;
    pcsReplyMap.delete(firstKey);
  }
  pcsReplyMap.set(msgId, data);
}

// ── Helper: send SMS from PCS number ─────────────────────────────────────────
function sendPcsSms(to, body) {
  return new Promise((resolve, reject) => {
    const params = new URLSearchParams({
      To: to,
      From: PCS_FROM_NUMBER,
      Body: body,
    }).toString();
    const options = {
      hostname: 'api.twilio.com',
      path: `/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`,
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(params),
      },
    };
    const req = https.request(options, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch { resolve({ status: 'unknown', raw: d }); } });
    });
    req.on('error', reject);
    req.write(params);
    req.end();
  });
}

// ── Helper: log SMS message to portal ────────────────────────────────────────
function logSmsToPortal(data) {
  const payload = JSON.stringify(data);
  const url = new URL('/api/messages', APP_URL_BASE);
  const opts = {
    hostname: url.hostname,
    port: url.port || 443,
    path: url.pathname,
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${INTERNAL_SECRET}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload),
    },
  };
  return new Promise((resolve) => {
    const req = https.request(opts, (res) => {
      let d = ''; res.on('data', c => d += c);
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch { resolve({ raw: d }); } });
    });
    req.on('error', (e) => { console.error('[PCS-SMS] portal log error:', e.message); resolve({ error: e.message }); });
    req.write(payload);
    req.end();
  });
}

// ── Helper: look up PCS lead by phone ────────────────────────────────────────
function lookupPcsContact(phone) {
  const enc = encodeURIComponent(phone);
  const url = new URL(`/api/leads?phone=${enc}&orgId=${PCS_ORG_ID}`, APP_URL_BASE);
  return new Promise((resolve) => {
    const opts = {
      hostname: url.hostname, path: url.pathname + url.search, method: 'GET',
      headers: { 'Authorization': `Bearer ${INTERNAL_SECRET}` },
    };
    const req = https.request(opts, (res) => {
      let d = ''; res.on('data', c => d += c);
      res.on('end', () => {
        try {
          const data = JSON.parse(d);
          const lead = Array.isArray(data) ? data[0] : (data.leads?.[0] || data.lead || null);
          resolve(lead || null);
        } catch { resolve(null); }
      });
    });
    req.on('error', () => resolve(null));
    req.end();
  });
}

// ── Helper: send Twilio SMS ───────────────────────────────────────────────────
function sendSMS(to, body) {
  return new Promise((resolve, reject) => {
    const params = new URLSearchParams({
      To: to,
      From: TWILIO_FROM_NUMBER,
      Body: body,
    }).toString();
    const options = {
      hostname: 'api.twilio.com',
      path: `/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`,
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(params),
      },
    };
    const req = https.request(options, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve(JSON.parse(d)); } catch { resolve({ status: 'unknown', raw: d }); }
      });
    });
    req.on('error', reject);
    req.write(params);
    req.end();
  });
}

// ── Helper: ElevenLabs outbound call ─────────────────────────────────────────
function placeElevenLabsCall(agentId, toNumber, dynamicVars) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      agent_id: agentId,
      agent_phone_number_id: 'phnum_2601m8srkec9epkr6cv84dfgkf1v',
      to_number: toNumber,
      conversation_initiation_client_data: { dynamic_variables: dynamicVars },
    });
    const options = {
      hostname: 'api.elevenlabs.io',
      path: '/v1/convai/twilio/outbound-call',
      method: 'POST',
      headers: {
        'xi-api-key': process.env.ELEVENLABS_API_KEY || 'YOUR_ELEVENLABS_API_KEY_HERE',
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    };
    const req = https.request(options, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve(JSON.parse(d)); } catch { resolve({ raw: d }); }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ── Hook auth middleware ──────────────────────────────────────────────────────
function requireHookAuth(req, res, next) {
  const auth = req.headers['authorization'];
  if (auth !== `Bearer ${HOOK_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

// ── Cal.com helpers ──────────────────────────────────────────────────────────

/** Parse a natural-language preferred_time into a {windowStart, windowEnd} in UTC. */
function parsePreferredTime(preferred) {
  const p = (preferred || '').toLowerCase();
  const now = new Date();
  const nyOffset = -5; // ET (UTC-5 in Dec)
  const toNY = (d) => new Date(d.getTime() + nyOffset * 3600000);
  const fromNY = (d) => new Date(d.getTime() - nyOffset * 3600000);

  // Start from today in ET
  let base = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const days = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  const matchDay = days.findIndex(d => p.includes(d));

  if (p.includes('tomorrow')) {
    base = new Date(base.getTime() + 86400000);
  } else if (matchDay !== -1) {
    const todayDay = new Date().getDay();
    let diff = matchDay - todayDay;
    if (diff <= 0) diff += 7;
    base = new Date(base.getTime() + diff * 86400000);
  } else if (p.includes('next week')) {
    base = new Date(base.getTime() + 7 * 86400000);
  } else if (p.includes('today') || p.includes('this afternoon') || p.includes('this morning')) {
    // keep base = today
  } else {
    // default to tomorrow
    base = new Date(base.getTime() + 86400000);
  }

  let startHour = 9, endHour = 17;
  if (p.includes('morning')) { startHour = 8; endHour = 12; }
  else if (p.includes('afternoon')) { startHour = 12; endHour = 17; }
  else if (p.includes('evening') || p.includes('night')) { startHour = 16; endHour = 19; }

  const windowStart = new Date(Date.UTC(
    base.getFullYear(), base.getMonth(), base.getDate(),
    startHour - nyOffset, 0, 0
  ));
  const windowEnd = new Date(Date.UTC(
    base.getFullYear(), base.getMonth(), base.getDate(),
    endHour - nyOffset, 0, 0
  ));

  return { windowStart, windowEnd };
}

/** Find the first available Cal.com slot in a time window. Returns ISO string or null. */
async function findCalSlot(windowStart, windowEnd) {
  return new Promise((resolve) => {
    const params = new URLSearchParams({
      startTime: windowStart.toISOString(),
      endTime: windowEnd.toISOString(),
      eventTypeId: String(CAL_EVENT_TYPE_ID),
    });
    const options = {
      hostname: 'api.cal.com',
      path: `/v2/slots/available?${params}`,
      method: 'GET',
      headers: {
        'cal-api-version': CAL_API_VERSION,
        'Authorization': `Bearer ${CAL_API_KEY}`,
      },
    };
    const req = https.request(options, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          const json = JSON.parse(d);
          // Response: { data: { slots: { "YYYY-MM-DD": [{time:"..."},...] } } }
          const slots = json?.data?.slots || {};
          const allSlots = Object.values(slots).flat().map(s => s.time).filter(Boolean).sort();
          resolve(allSlots[0] || null);
        } catch { resolve(null); }
      });
    });
    req.on('error', () => resolve(null));
    req.end();
  });
}

/** Create a Cal.com booking. Returns the booking object or null. */
async function createCalBooking(slotIso, attendeeName, attendeePhone, company, trade) {
  return new Promise((resolve) => {
    // Cal.com v2 (2024-06-14) format: responses at top level, timeZone/language top-level
    const body = JSON.stringify({
      eventTypeId: CAL_EVENT_TYPE_ID,
      start: slotIso,
      responses: {
        name: attendeeName,
        // booking+PHONE@forgepipelineai.com — domain has valid MX, keeps leads identifiable
        email: `booking+${attendeePhone.replace(/\D/g,'')}@forgepipelineai.com`,
      },
      timeZone: 'America/New_York',
      language: 'en',
      metadata: { company: company || '', trade: trade || '', phone: attendeePhone },
    });
    const options = {
      hostname: 'api.cal.com',
      path: '/v2/bookings',
      method: 'POST',
      headers: {
        'cal-api-version': CAL_API_VERSION,
        'Authorization': `Bearer ${CAL_API_KEY}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    };
    const req = https.request(options, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve(JSON.parse(d)); } catch { resolve(null); }
      });
    });
    req.on('error', () => resolve(null));
    req.write(body);
    req.end();
  });
}

// ── POST /hook/book-callback ──────────────────────────────────────────────────
app.post('/hook/book-callback', requireHookAuth, async (req, res) => {
  const { name, phone, company, trade, preferred_time } = req.body;
  console.log(`[HOOK] book-callback name=${name} phone=${phone} company=${company} trade=${trade} time=${preferred_time}`);

  const results = {};

  // ── 1. Find available Cal.com slot and create real booking ──
  let bookedSlot = null;
  let calBookingId = null;
  let calBookingUid = null;
  try {
    const { windowStart, windowEnd } = parsePreferredTime(preferred_time);
    console.log(`[HOOK] Cal.com slot search: ${windowStart.toISOString()} → ${windowEnd.toISOString()}`);

    let slot = await findCalSlot(windowStart, windowEnd);

    // If no slot in preferred window, try full next business day
    if (!slot) {
      const fallbackStart = new Date(windowStart.getTime());
      fallbackStart.setUTCHours(13, 0, 0); // 9am ET
      const fallbackEnd = new Date(windowStart.getTime());
      fallbackEnd.setUTCHours(22, 0, 0); // 5pm ET
      slot = await findCalSlot(fallbackStart, fallbackEnd);
    }
    // Try next 3 days if still nothing
    if (!slot) {
      for (let i = 1; i <= 3 && !slot; i++) {
        const d = new Date(windowStart.getTime() + i * 86400000);
        d.setUTCHours(13, 0, 0);
        const de = new Date(d.getTime() + 8 * 3600000);
        slot = await findCalSlot(d, de);
      }
    }

    if (slot) {
      console.log(`[HOOK] Found Cal.com slot: ${slot}`);
      const booking = await createCalBooking(slot, name, phone, company, trade);
      if (booking?.data?.id || booking?.data?.uid) {
        calBookingId = booking?.data?.id;
        calBookingUid = booking?.data?.uid;
        bookedSlot = slot;
        console.log(`[HOOK] Cal.com booked: id=${calBookingId} uid=${calBookingUid} slot=${bookedSlot}`);
        results.cal = { id: calBookingId, uid: calBookingUid, slot: bookedSlot };
      } else {
        console.error('[HOOK] Cal.com booking response unexpected:', JSON.stringify(booking)?.slice(0,300));
        results.cal = { error: 'booking_response_unexpected', raw: JSON.stringify(booking)?.slice(0,200) };
      }
    } else {
      console.warn('[HOOK] No Cal.com slot found in window');
      results.cal = { error: 'no_slot_found' };
    }
  } catch (err) {
    console.error('[HOOK] Cal.com error:', err.message);
    results.cal = { error: err.message };
  }

  // Format slot for human-readable confirmation
  let slotDisplay = preferred_time;
  if (bookedSlot) {
    try {
      slotDisplay = new Date(bookedSlot).toLocaleString('en-US', {
        timeZone: 'America/New_York',
        weekday: 'long', month: 'short', day: 'numeric',
        hour: 'numeric', minute: '2-digit', hour12: true,
      });
    } catch {}
  }

  // ── 2. Send SMS ──
  try {
    const bookingNote = bookedSlot
      ? `Your strategy call with Trevor is booked for ${slotDisplay} ET.`
      : `Preferred time noted: ${preferred_time}. Book your exact slot:`;
    const smsBody = `Hi ${name}! ${bookingNote} ${CAL_BOOKING_URL} — Reply STOP to opt out.`;
    const sms = await sendSMS(phone, smsBody);
    results.sms = { sid: sms.sid, status: sms.status };
    console.log(`[HOOK] SMS sent: ${sms.sid} status=${sms.status}`);
  } catch (err) {
    console.error('[HOOK] SMS error:', err.message);
    results.sms = { error: err.message };
  }

  // ── 3. Send Telegram ──
  try {
    const calLine = bookedSlot
      ? `Booked: ${slotDisplay} ET (Cal ID: ${calBookingId || calBookingUid})`
      : `No slot booked — ${results.cal?.error || 'unknown'}. Send them: ${CAL_BOOKING_URL}`;
    const tgMsg = `🔥 New ForgePipeline lead\nName: ${name}\nPhone: ${phone}\nCompany: ${company}\nTrade: ${trade}\nPreferred time: ${preferred_time}\n${calLine}`;
    const tg = await sendTelegram(tgMsg);
    results.telegram = { ok: tg.ok, message_id: tg.result?.message_id };
    console.log(`[HOOK] Telegram sent: ok=${tg.ok} message_id=${tg.result?.message_id}`);
  } catch (err) {
    console.error('[HOOK] Telegram error:', err.message);
    results.telegram = { error: err.message };
  }

  res.json({
    success: true,
    booking_url: CAL_BOOKING_URL,
    cal_booking_id: calBookingId,
    cal_booking_uid: calBookingUid,
    booked_slot: bookedSlot,
    slot_display: slotDisplay,
    results,
  });
});

// ── POST /hook/trigger-demo ───────────────────────────────────────────────────
app.post('/hook/trigger-demo', requireHookAuth, async (req, res) => {
  const { company_name, trade, phone } = req.body;
  console.log(`[HOOK] trigger-demo company=${company_name} trade=${trade} phone=${phone}`);

  try {
    const result = await placeElevenLabsCall(
      'agent_0501m8sw62pcezxt0s594p8e0jxg',
      phone,
      { company_name, trade }
    );
    console.log(`[HOOK] ElevenLabs call placed:`, JSON.stringify(result));
    res.json({ success: true, conversation_id: result.callSid || result.conversation_id || result.call_sid || result.sid, raw: result });
  } catch (err) {
    console.error('[HOOK] trigger-demo error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ ok: true, service: 'forgepipeline-media-stream', ts: new Date().toISOString() });
});

// ── Greeting pre-generation ───────────────────────────────────────────────────
// Pre-generate greeting audio at startup so it can be streamed immediately
// on WebSocket connect — eliminating the 6+ second silence gap from <Say>.
const GREETING_TEXT = `Hi, this is Tara, an AI employee for Forge Pipeline. Just so you know, you're speaking with an artificial intelligence. I'm fully trained to help. How can I help you today?`;
let greetingBuffer = null;

async function preloadGreeting() {
  try {
    console.log('[GREETING] Pre-generating greeting audio...');
    const t0 = Date.now();
    greetingBuffer = await generateGreeting(GREETING_TEXT);
    console.log(`[GREETING] Pre-generated ${greetingBuffer.length} bytes in ${Date.now() - t0}ms`);
  } catch (err) {
    console.error('[GREETING] Pre-generation failed (will fall back to <Say>):', err.message);
    greetingBuffer = null;
  }
}

// Track when TwiML was fetched per call for timing measurement
const twimlCalledAt = new Map();

// ── Shared TwiML builder ──────────────────────────────────────────────────────
function buildTwiML(wsUrl, record = false) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <Stream url="${wsUrl}">
      <Parameter name="record" value="${record ? 'true' : 'false'}"/>
    </Stream>
  </Connect>
</Response>`;
}

// ── Production TwiML ──────────────────────────────────────────────────────────
app.post('/twiml', (req, res) => {
  const wsUrl = process.env.WS_URL || `wss://${req.headers.host}/stream`;
  const callSid = req.body?.CallSid;
  if (callSid) twimlCalledAt.set(callSid, Date.now());
  res.set('Content-Type', 'text/xml');
  res.send(buildTwiML(wsUrl, false));
});

// ── Test TwiML (recording ENABLED — for test number +14709703015 only) ────────
app.post('/twiml-test', (req, res) => {
  const wsUrl = process.env.WS_URL || `wss://${req.headers.host}/stream`;
  const callSid = req.body?.CallSid;
  if (callSid) twimlCalledAt.set(callSid, Date.now());
  res.set('Content-Type', 'text/xml');
  res.send(buildTwiML(wsUrl, true));
});

// ── POST /twiml-demo — demo line (+14709703015): fictional roofing co, dual-channel record ──
// Routes to ElevenLabs Demo Receptionist (agent_0501m8sw62pcezxt0s594p8e0jxg)
// with dual-channel Twilio recording so Trevor can capture real samples.
const DEMO_AGENT_ID = 'agent_0501m8sw62pcezxt0s594p8e0jxg';
app.post('/twiml-demo', (req, res) => {
  const PUBLIC_URL = process.env.PUBLIC_URL || 'https://forgepipeline-media-stream-production.up.railway.app';
  const recordingCallback = `${PUBLIC_URL}/recording-status`;
  res.set('Content-Type', 'text/xml');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Record recordingStatusCallback="${recordingCallback}" recordingChannels="dual" trim="do-not-trim" />
  <Connect>
    <Stream url="wss://api.elevenlabs.io/twilio/inbound_call">
      <Parameter name="agent_id" value="${DEMO_AGENT_ID}" />
      <Parameter name="company_name" value="Peachtree Roofing" />
      <Parameter name="trade" value="roofing" />
    </Stream>
  </Connect>
</Response>`);
});

// ── POST /hook/pcs-sms — Twilio SMS webhook for PCS 404-777-4006 ───────────────
app.post('/hook/pcs-sms', async (req, res) => {
  // Always ack immediately — Twilio needs <15s response
  res.set('Content-Type', 'text/xml').send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
  try {
    const from = req.body.From || '';
    const body = req.body.Body || '';
    const messageSid = req.body.MessageSid || '';
    if (!from || !body) return;

    // Look up contact name in portal
    const lead = await lookupPcsContact(from);
    const contactName = lead?.name || lead?.firstName
      ? `${lead.firstName || ''} ${lead.lastName || ''}`.trim()
      : null;
    const displayName = contactName || from;
    const leadId = lead?.id || null;
    const isNewNumber = !pcsTouchedNumbers.has(from);

    console.log(`[PCS-SMS] inbound from=${from} name=${displayName} new=${isNewNumber} body=${body.slice(0,80)}`);

    // Forward to Trevor Telegram with force_reply so his reply routes back
    const tgText = `PCS Text - ${displayName}\n${from}\n\n${body}`;
    console.log(`[PCS-SMS] sending TG msg token_set=${!!TELEGRAM_BOT_TOKEN} chat=${TELEGRAM_CHAT_ID}`);
    let tgResult;
    try {
      tgResult = await sendTelegramMsg(tgText, {
        reply_markup: { force_reply: true, selective: false },
      });
      console.log(`[PCS-SMS] TG result ok=${tgResult?.ok} msg_id=${tgResult?.result?.message_id} err=${tgResult?.description || 'none'}`);
    } catch (tgErr) {
      console.error(`[PCS-SMS] TG send threw:`, tgErr.message);
    }
    const tgMsgId = tgResult?.result?.message_id;
    if (tgMsgId) storePcsReply(tgMsgId, { from, contactName: displayName, leadId, isNewNumber });

    // Log inbound to portal
    await logSmsToPortal({
      organizationId: PCS_ORG_ID,
      leadId,
      from,
      to: PCS_FROM_NUMBER,
      body,
      direction: 'INBOUND',
      twilioSid: messageSid,
      aiGenerated: false,
      senderType: 'customer',
    });
  } catch (err) {
    console.error('[PCS-SMS] error:', err.message);
  }
});

// ── POST /hook/telegram — Telegram bot webhook (Trevor reply → PCS SMS) ───────
app.post('/hook/telegram', async (req, res) => {
  res.json({ ok: true }); // ack immediately
  try {
    const update = req.body;
    const msg = update.message || update.edited_message;
    if (!msg) return;

    // Only handle messages from Trevor (chat ID must match)
    if (String(msg.chat?.id) !== String(TELEGRAM_CHAT_ID)) return;

    const text = (msg.text || '').trim();
    if (!text) return;

    // ── Case 1: Reply to a forwarded PCS SMS ─────────────────────────────────
    const replyToId = msg.reply_to_message?.message_id;
    if (replyToId && pcsReplyMap.has(replyToId)) {
      const { from, contactName, leadId } = pcsReplyMap.get(replyToId);
      const optOut = !pcsTouchedNumbers.has(from)
        ? '\n\nReply STOP to unsubscribe from text messages.' : '';
      pcsTouchedNumbers.add(from);
      const outBody = text + optOut;
      const result = await sendPcsSms(from, outBody);
      console.log(`[PCS-SMS] reply sent to=${from} sid=${result.sid}`);
      await logSmsToPortal({
        organizationId: PCS_ORG_ID,
        leadId,
        from: PCS_FROM_NUMBER,
        to: from,
        body: outBody,
        direction: 'OUTBOUND',
        twilioSid: result.sid,
        aiGenerated: false,
        senderType: 'owner',
      });
      await sendTelegramMsg(`✅ Sent to ${contactName}`);
      return;
    }

    // ── Case 2: "text [name or number]: message" new outbound ────────────────
    const textCmd = text.match(/^text\s+(.+?):\s*(.+)$/i);
    if (textCmd) {
      const target = textCmd[1].trim();
      const outBody = textCmd[2].trim();

      // Resolve phone: if it looks like a number use it; else look up by name
      let toPhone = null;
      let contactName = target;
      let leadId = null;

      if (/^[+\d\s()-]{7,}$/.test(target)) {
        // Looks like a phone number
        toPhone = target.replace(/[\s()-]/g, '');
        if (!toPhone.startsWith('+')) toPhone = '+1' + toPhone;
        const lead = await lookupPcsContact(toPhone);
        contactName = lead ? (`${lead.firstName || ''} ${lead.lastName || ''}`.trim() || toPhone) : toPhone;
        leadId = lead?.id || null;
      } else {
        // Try name lookup from portal
        const encName = encodeURIComponent(target);
        const url = new URL(`/api/leads?name=${encName}&orgId=${PCS_ORG_ID}`, APP_URL_BASE);
        const lead = await new Promise((resolve) => {
          const req = https.request(
            { hostname: url.hostname, path: url.pathname + url.search, method: 'GET',
              headers: { 'Authorization': `Bearer ${INTERNAL_SECRET}` } },
            (res) => {
              let d = ''; res.on('data', c => d += c);
              res.on('end', () => { try { const data = JSON.parse(d); resolve(Array.isArray(data) ? data[0] : (data.leads?.[0] || null)); } catch { resolve(null); } });
            }
          ).on('error', () => resolve(null)).end();
        });
        if (!lead?.phone) {
          await sendTelegramMsg(`❌ No PCS contact found for "${target}". Use a phone number or exact name.`);
          return;
        }
        toPhone = lead.phone;
        contactName = `${lead.firstName || ''} ${lead.lastName || ''}`.trim() || toPhone;
        leadId = lead.id;
      }

      const optOut = !pcsTouchedNumbers.has(toPhone)
        ? '\n\nReply STOP to unsubscribe from text messages.' : '';
      pcsTouchedNumbers.add(toPhone);
      const finalBody = outBody + optOut;
      const result = await sendPcsSms(toPhone, finalBody);
      console.log(`[PCS-SMS] new outbound to=${toPhone} sid=${result.sid}`);
      await logSmsToPortal({
        organizationId: PCS_ORG_ID,
        leadId,
        from: PCS_FROM_NUMBER,
        to: toPhone,
        body: finalBody,
        direction: 'OUTBOUND',
        twilioSid: result.sid,
        aiGenerated: false,
        senderType: 'owner',
      });
      await sendTelegramMsg(`✅ Sent to ${contactName} (${toPhone})`);
      return;
    }

    // ── Unrecognized message — show help ─────────────────────────────────────
    await sendTelegramMsg(`ℹ️ Commands:\n• Reply to a forwarded message to send SMS back to that contact\n• <code>text [name or +1number]: message text</code> — new outbound SMS`);
  } catch (err) {
    console.error('[TG-HOOK] error:', err.message);
  }
});

// ── POST /hook/pcs-lead — ElevenLabs post-call webhook for PCS ─────────────────
app.post('/hook/pcs-lead', async (req, res) => {
  res.json({ received: true }); // ack immediately
  try {
    const body = req.body || {};
    const summary = body?.analysis?.transcript_summary
      || body?.summary
      || body?.transcript?.map?.(t => `${t.role}: ${t.message}`).join(' | ').slice(0, 300)
      || 'No summary available';
    const convId = body.conversation_id || '?';
    const caller = body?.metadata?.phone_number || body?.caller_phone || 'unknown';
    const msg = `📋 PCS lead — ${caller}\nConv: ${convId}\n${summary}`;
    console.log('[HOOK] pcs-lead:', msg.slice(0, 200));
    await sendTelegram(msg);
    await sendSMS('+14043886888', msg.slice(0, 320));

    // Forward to Next.js portal to create/update Lead in DB
    const APP_URL = process.env.APP_URL || 'https://app.forgepipelineai.com';
    const HOOK_SECRET = process.env.WEBHOOK_SECRET || 'forgepipeline-hook-2026';
    const payload = JSON.stringify({
      ...body,
      agent_id: body.agent_id || 'agent_0301m8zwnv1nfjgsa687fk9j02t8',
    });
    https.request(
      { hostname: new URL(APP_URL).hostname, path: '/api/webhooks/post-call', method: 'POST',
        headers: { 'Authorization': `Bearer ${HOOK_SECRET}`, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } },
      (r) => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>console.log('[HOOK] pcs-lead portal:', d.slice(0,120))); }
    ).on('error', (e) => console.error('[HOOK] pcs-lead portal error:', e.message))
     .end(payload);
  } catch (err) {
    console.error('[HOOK] pcs-lead error:', err.message);
  }
});



// ── ForgePipeline AI — persistent scheduling + drop detection stores ──────────
const dropConsent    = new Map();  // phone → {consent, ts}
const goodbyeStore   = new Map();  // phone → {ts}  — set by mark_goodbye tool
const recentContacts = new Map();  // phone → {name, ts}
const contactsByName = new Map();  // lower-name → phone
const CONSENT_TTL_MS = 3 * 60 * 60 * 1000;   // 3 h
const CONTACT_TTL_MS = 24 * 60 * 60 * 1000;  // 24 h
const FP_BIZ_NAME    = process.env.FP_BIZ_NAME       || 'ForgePipeline';
const GOOGLE_REVIEW  = process.env.GOOGLE_REVIEW_LINK || 'https://g.page/forgepipelineai/review';
const MSG_SVC_SID    = process.env.TWILIO_MSG_SVC_SID || 'MGe64a80f6397a71a1ecd155b107e80ff2';

function pruneStores() {
  const now = Date.now();
  for (const [k, v] of recentContacts) if (now - v.ts > CONTACT_TTL_MS) recentContacts.delete(k);
  for (const [k, v] of dropConsent)    if (now - v.ts > CONSENT_TTL_MS) dropConsent.delete(k);
}

function storeContact(phone, name) {
  recentContacts.set(phone, { name, ts: Date.now() });
  if (name) contactsByName.set(name.trim().toLowerCase(), phone);
  pruneStores();
}

// ── Helper: schedule SMS via Twilio Scheduled Messages (persistent) ───────────
function scheduleSMS(to, body, sendAtDate) {
  return new Promise((resolve, reject) => {
    const params = new URLSearchParams({
      To:                to,
      MessagingServiceSid: MSG_SVC_SID,
      Body:              body,
      ScheduleType:      'fixed',
      SendAt:            sendAtDate.toISOString(),
    }).toString();
    const options = {
      hostname: 'api.twilio.com',
      path:     `/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`,
      method:   'POST',
      headers:  {
        'Authorization': 'Basic ' + Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64'),
        'Content-Type':  'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(params),
      },
    };
    const req = https.request(options, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve(JSON.parse(d)); } catch { resolve({ raw: d }); }
      });
    });
    req.on('error', reject);
    req.write(params);
    req.end();
  });
}

// ── POST /hook/fp/log-consent ─────────────────────────────────────────────────
app.post('/hook/fp/log-consent', requireHookAuth, (req, res) => {
  const { phone, consent } = req.body || {};
  if (!phone) return res.json({ success: false, reason: 'phone required' });
  const key = phone.replace(/\D/g, '').slice(-10);
  dropConsent.set(key, { consent: !!consent, ts: Date.now() });
  console.log(`[FP:consent] phone=${key} consent=${consent}`);
  res.json({ success: true });
});

// ── POST /hook/fp/mark-goodbye ────────────────────────────────────────────────
app.post('/hook/fp/mark-goodbye', requireHookAuth, (req, res) => {
  const { phone } = req.body || {};
  if (!phone) return res.json({ success: false, reason: 'phone required' });
  const key = phone.replace(/\D/g, '').slice(-10);
  goodbyeStore.set(key, { ts: Date.now() });
  console.log(`[FP:goodbye] phone=${key} — clean end marked`);
  res.json({ success: true });
});

// ── POST /hook/fp/send-text ───────────────────────────────────────────────────
app.post('/hook/fp/send-text', requireHookAuth, async (req, res) => {
  const { phone, type, customer_name, appointment_datetime, business_name } = req.body || {};
  if (!phone || !type) return res.json({ success: false, reason: 'phone and type required' });
  const biz  = business_name || FP_BIZ_NAME;
  const name = customer_name || 'there';
  const opt  = 'Reply STOP to opt out.';
  try {
    if (type === 'confirmation') {
      const when = appointment_datetime ? ` for ${appointment_datetime}` : '';
      const msg  = `${biz}: Hi ${name}! Your appointment${when} is confirmed. We'll be in touch with details. ${opt}`;
      await sendSMS(phone, msg);
      storeContact(phone.replace(/\D/g,'').slice(-10), name);
      return res.json({ success: true, type, message_sent: msg });
    }

    if (type === 'reminder') {
      if (!appointment_datetime) return res.json({ success: false, reason: 'appointment_datetime required' });
      const apptTs = new Date(appointment_datetime).getTime();
      if (isNaN(apptTs)) return res.json({ success: false, reason: 'invalid appointment_datetime' });
      const fireAt = new Date(apptTs - 24 * 60 * 60 * 1000);
      if (fireAt.getTime() <= Date.now() || fireAt.getTime() > Date.now() + 7 * 24 * 60 * 60 * 1000)
        return res.json({ success: false, reason: 'appointment must be 1-7 days from now' });

      const remindMsg = `${biz}: Reminder — your appointment is tomorrow. Questions? Just call us. ${opt}`;

      // Use Twilio Scheduled Messages (persistent across restarts)
      const scheduled = await scheduleSMS(phone, remindMsg, fireAt).catch(err => {
        console.error('[FP:reminder] Twilio schedule failed:', err.message, '— using setTimeout fallback');
        return null;
      });

      if (scheduled && scheduled.sid) {
        console.log(`[FP:reminder] Twilio scheduled SID=${scheduled.sid} fires at ${fireAt.toISOString()}`);
        storeContact(phone.replace(/\D/g,'').slice(-10), name);
        return res.json({ success: true, type, reminder_scheduled: true, via: 'twilio', message_sid: scheduled.sid, fires_at: fireAt.toISOString() });
      }

      // Fallback: in-process setTimeout (non-persistent but better than nothing)
      setTimeout(async () => {
        try { await sendSMS(phone, remindMsg); }
        catch (e) { console.error('[FP:reminder-fallback] SMS failed:', e.message); }
      }, fireAt.getTime() - Date.now());
      storeContact(phone.replace(/\D/g,'').slice(-10), name);
      return res.json({ success: true, type, reminder_scheduled: true, via: 'timeout_fallback', fires_at: fireAt.toISOString() });
    }

    if (type === 'thank_you') {
      const msg = `${biz}: Thanks, ${name} — great working with you! If you have a minute, a quick review means the world to us: ${GOOGLE_REVIEW} ${opt}`;
      await sendSMS(phone, msg);
      storeContact(phone.replace(/\D/g,'').slice(-10), name);
      return res.json({ success: true, type, message_sent: msg });
    }

    return res.json({ success: false, reason: `unknown type '${type}'` });
  } catch (err) {
    console.error('[FP:send-text] error:', err.message);
    return res.json({ success: false, reason: err.message });
  }
});

// ── POST /hook/fp/post-call — drop detection (StatusCallback + ElevenLabs) ────
// Dropped = call ended WITHOUT mark_goodbye being called (any duration)
app.post('/hook/fp/post-call', async (req, res) => {
  res.json({ received: true });
  try {
    const body      = req.body || {};
    const isTwilio  = !!(body.CallStatus || body.CallSid);
    let phone;

    if (isTwilio) {
      const dir     = (body.Direction || '').toLowerCase();
      const from    = (body.From || '').replace(/\D/g,'').slice(-10);
      const to      = (body.To   || '').replace(/\D/g,'').slice(-10);
      // For inbound calls: From = customer. For outbound (ElevenLabs calling someone): To = customer.
      phone = dir.includes('outbound') ? to : from;
      const status  = (body.CallStatus || '').toLowerCase();
      console.log(`[FP:post-call] Twilio status=${status} dir=${dir} phone=${phone}`);
      // Ignore non-completed statuses that aren't real drops (queued, ringing, initiated, in-progress)
      if (['queued','ringing','initiated','in-progress'].includes(status)) return;
    } else {
      // ElevenLabs post-call format
      const rawPhone = body?.metadata?.phone_number || body?.caller_phone || '';
      phone = rawPhone.replace(/\D/g,'').slice(-10);
      const reason  = body?.analysis?.termination_reason || 'unknown';
      const dur     = body?.metadata?.call_duration_secs || 0;
      const transcript = (body?.transcript || []).map(m => m.message || '').join(' ');
      const nameMatch  = transcript.match(/(?:name is|i'm|i am|this is)\s+([A-Z][a-zA-Z '-]{1,25})/);
      if (nameMatch && phone) storeContact(phone, nameMatch[1].trim());
      console.log(`[FP:post-call] EL reason=${reason} dur=${dur}s phone=${phone}`);
    }

    if (!phone) return;

    // Clean end? mark_goodbye was called → no drop action
    if (goodbyeStore.has(phone)) {
      goodbyeStore.delete(phone);
      console.log(`[FP:post-call] phone=${phone} clean end (goodbye marked) — no action`);
      return;
    }

    // Dropped: consent was stored (Tara got to the consent question)
    const consent = dropConsent.get(phone);
    if (!consent) {
      console.log(`[FP:post-call] phone=${phone} no consent on file — likely too-short call, skipping`);
      return;
    }

    const biz = FP_BIZ_NAME;
    const disconnectMsg = `${biz}: Looks like we got disconnected — sorry about that! Call us back any time, or we can try you again. Reply STOP to opt out.`;
    console.log(`[FP:post-call] DROP detected phone=${phone} consent=${consent.consent}`);
    await sendSMS('+1' + phone, disconnectMsg).catch(e => console.error('[FP:drop-sms]', e.message));

    if (consent.consent) {
      console.log(`[FP:post-call] placing ONE callback to +1${phone}`);
      await placeElevenLabsCall(
        'agent_7801m8srj5mhe5y9mmgemzt4520k',
        '+1' + phone,
        { reconnect: 'true' }
      ).catch(e => console.error('[FP:callback]', e.message));
    }
    dropConsent.delete(phone);
  } catch (err) {
    console.error('[FP:post-call] error:', err.message);
  }
});

// ── POST /hook/fp/sms-inbound — owner texts "done – [name] [phone]" ───────────
app.post('/hook/fp/sms-inbound', async (req, res) => {
  res.sendStatus(200);
  try {
    const ownerPhone = req.body?.From || '';
    const msgRaw     = (req.body?.Body || '').trim();
    const doneMatch  = msgRaw.match(/^done\s*[-\u2013\u2014]\s*(.+)$/i);
    if (!doneMatch) return;
    const payload    = doneMatch[1].trim();
    const phoneEx    = payload.match(/(\+?1?\d{10,})/);
    const rawCustPhone = phoneEx ? phoneEx[1].replace(/\D/g,'').slice(-10) : null;
    const custName   = payload.replace(/\+?1?[\d\s().-]{10,}/, '').trim() || 'customer';
    let targetPhone  = rawCustPhone;
    if (!targetPhone) targetPhone = contactsByName.get(custName.toLowerCase());
    if (!targetPhone) {
      await sendSMS(ownerPhone, `Couldn't find a number for "${custName}". Try: done - Name +14041234567`).catch(() => {});
      return;
    }
    const to  = '+1' + targetPhone;
    const msg = `${FP_BIZ_NAME}: Thanks, ${custName} — great working with you! A quick review means the world to us: ${GOOGLE_REVIEW} Reply STOP to opt out.`;
    await sendSMS(to, msg);
    await sendSMS(ownerPhone, `Review text sent to ${custName} (${to})`).catch(() => {});
    console.log(`[FP:after-job] review sent to ${to}`);
  } catch (err) {
    console.error('[FP:sms-inbound] error:', err.message);
  }
});

// ── POST /twiml-test-auto — self-test: answers, says "yes", then hangs up ─────
// Routes temporarily to this TwiML for drop detection self-tests
app.post('/twiml-test-auto', (req, res) => {
  res.set('Content-Type', 'text/xml');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Pause length="3"/>
  <Say>Yes, that is fine.</Say>
  <Pause length="20"/>
  <Hangup/>
</Response>`);
});


// ── Twilio recording callback ─────────────────────────────────────────────────
app.post('/recording-status', (req, res) => {
  const { CallSid, RecordingUrl, RecordingStatus, RecordingDuration } = req.body;
  console.log(`[RECORDING] CallSid=${CallSid} Status=${RecordingStatus} Duration=${RecordingDuration}s URL=${RecordingUrl}`);
  res.sendStatus(200);
});

// ── Shopify Admin API helper ─────────────────────────────────────────────────
const SHOPIFY_STORE   = process.env.SHOPIFY_STORE   || 'mw1mdi-n1.myshopify.com';
const SHOPIFY_TOKEN   = process.env.SHOPIFY_TOKEN   || '';   // Set via Railway env — from Kaz

function shopifyRequest(path, method = 'GET', body = null) {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : null;
    const options = {
      hostname: SHOPIFY_STORE,
      path,
      method,
      headers: {
        'X-Shopify-Access-Token': SHOPIFY_TOKEN,
        'Content-Type': 'application/json',
        ...(bodyStr ? { 'Content-Length': Buffer.byteLength(bodyStr) } : {}),
      },
    };
    const req = https.request(options, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(d) }); }
        catch { resolve({ status: res.statusCode, body: d }); }
      });
    });
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

// Normalise a phone number to E.164-ish digits for loose matching
function digitsOnly(s) { return String(s || '').replace(/\D/g, ''); }

// Find an order by number and verify identity (phone or email must match)
async function fetchAndVerifyOrder(orderNumber, identifier) {
  if (!SHOPIFY_TOKEN) return { error: 'shopify_not_configured' };
  const name = encodeURIComponent('#' + String(orderNumber).replace(/^#/, ''));
  const result = await shopifyRequest(`/admin/api/2024-01/orders.json?name=${name}&status=any&limit=5`);
  if (result.status !== 200) return { error: 'shopify_api_error', status: result.status };
  const orders = result.body.orders || [];
  if (!orders.length) return { error: 'order_not_found' };
  const idNorm = identifier.toLowerCase().trim();
  const idDigits = digitsOnly(identifier);
  const order = orders.find(o => {
    const emailMatch = (o.email || '').toLowerCase() === idNorm;
    const phoneMatch = idDigits.length >= 7 &&
      (digitsOnly(o.phone || '').includes(idDigits) ||
       digitsOnly(o.billing_address?.phone || '').includes(idDigits) ||
       digitsOnly(o.shipping_address?.phone || '').includes(idDigits));
    return emailMatch || phoneMatch;
  });
  if (!order) return { error: 'identity_mismatch' };
  return { order };
}

// ── PCS tool: lookup_order ────────────────────────────────────────────────────
app.post('/hook/pcs/lookup-order', requireHookAuth, async (req, res) => {
  const { order_number, identifier } = req.body || {};
  if (!order_number || !identifier) {
    return res.json({ success: false, message: 'I need both the order number and the phone number or email address on the order to look that up.' });
  }
  console.log(`[PCS:lookup_order] order=${order_number} id=${identifier}`);
  try {
    if (!SHOPIFY_TOKEN) {
      return res.json({ success: false, message: "I'm not able to look up orders right now. Please have the owner check back shortly." });
    }
    const result = await fetchAndVerifyOrder(order_number, identifier);
    if (result.error === 'order_not_found') {
      return res.json({ success: false, message: `I wasn't able to find an order with number ${order_number}. Please double-check the number and try again.` });
    }
    if (result.error === 'identity_mismatch') {
      return res.json({ success: false, message: "The information you provided doesn't match what we have on file for that order. I'm not able to share order details without a match." });
    }
    if (result.error) {
      return res.json({ success: false, message: "I had trouble reaching the order system. Please try again in a moment." });
    }
    const o = result.order;
    const statusMap = { paid: 'paid', pending: 'pending', refunded: 'refunded', partially_refunded: 'partially refunded', voided: 'voided' };
    const fulfillMap = { fulfilled: 'fulfilled and shipped', partial: 'partially fulfilled', unfulfilled: 'not yet fulfilled', restocked: 'restocked' };
    const payStatus = statusMap[o.financial_status] || o.financial_status || 'unknown';
    const fulfillStatus = fulfillMap[o.fulfillment_status] || o.fulfillment_status || 'not yet fulfilled';
    // Extract tracking
    const trackingLines = [];
    (o.fulfillments || []).forEach(f => {
      if (f.tracking_number) trackingLines.push(`${f.tracking_company || 'carrier'}: ${f.tracking_number}`);
    });
    const trackingText = trackingLines.length ? trackingLines.join(', ') : null;
    let msg = `Order ${o.name} — payment is ${payStatus}, fulfillment is ${fulfillStatus}.`;
    if (trackingText) msg += ` Tracking: ${trackingText}.`;
    if (o.fulfillment_status === 'fulfilled' && !trackingText) msg += ' No tracking number is on file yet.';
    if (!o.fulfillment_status || o.fulfillment_status === 'unfulfilled') msg += ' The order is in the queue and has not shipped yet.';
    return res.json({ success: true, message: msg, order_name: o.name, payment_status: payStatus, fulfillment_status: fulfillStatus, tracking: trackingText });
  } catch (err) {
    console.error('[PCS:lookup_order] error:', err.message);
    return res.json({ success: false, message: "I had trouble checking that order right now. Please try again in a moment." });
  }
});

// ── PCS tool: request_change ──────────────────────────────────────────────────
app.post('/hook/pcs/request-change', requireHookAuth, async (req, res) => {
  const { order_number, identifier, change_type, details } = req.body || {};
  if (!order_number || !identifier || !change_type) {
    return res.json({ success: false, message: 'I need the order number, your contact info, and what you want changed before I can send that request.' });
  }
  console.log(`[PCS:request_change] order=${order_number} type=${change_type}`);
  try {
    if (!SHOPIFY_TOKEN) {
      return res.json({ success: false, message: "I'm not able to process change requests right now. Please contact us at orders@printcutstick.net." });
    }
    const result = await fetchAndVerifyOrder(order_number, identifier);
    if (result.error === 'order_not_found') {
      return res.json({ success: false, message: `I wasn't able to find an order with number ${order_number}. Please double-check and try again.` });
    }
    if (result.error === 'identity_mismatch') {
      return res.json({ success: false, message: "The information you provided doesn't match our records for that order." });
    }
    if (result.error) {
      return res.json({ success: false, message: "I had trouble reaching the order system. Please try again in a moment." });
    }
    const o = result.order;
    // Address change: only allowed if unfulfilled
    if (change_type === 'address') {
      const isUnfulfilled = !o.fulfillment_status || o.fulfillment_status === 'unfulfilled';
      if (!isUnfulfilled) {
        return res.json({ success: false, message: `I'm sorry — order ${o.name} has already been fulfilled or is in progress, so the shipping address can no longer be changed. Please contact us at orders@printcutstick.net for further help.` });
      }
    }
    // Send approval request to Trevor via Telegram + SMS
    const msg = `📦 PCS order change request\nOrder: ${o.name}\nCallerID: ${identifier}\nChange: ${change_type}\nDetails: ${details || '(none)'}\n\nPlease review and reply to caller or update in Shopify admin.`;
    await sendTelegram(msg);
    await sendSMS('+14043886888', msg.slice(0, 320));
    console.log('[PCS:request_change] approval request sent to Trevor');
    const confirmMsg = change_type === 'address'
      ? `Got it. I've sent your address change request for order ${o.name} to our team for approval. They'll follow up with you shortly. No automatic changes have been made.`
      : `Got it. I've sent your request for order ${o.name} to our team for review. They'll follow up with you shortly. No automatic changes have been made.`;
    return res.json({ success: true, message: confirmMsg, order_name: o.name, request_sent: true });
  } catch (err) {
    console.error('[PCS:request_change] error:', err.message);
    return res.json({ success: false, message: "I had trouble sending that request right now. Please contact us at orders@printcutstick.net." });
  }
});

// ── POST/GET /twiml-forward — Paused mode: forward calls to owner cell ────────
// Called by Twilio when Tara is paused; query param ?to= sets destination
app.all('/twiml-forward', (req, res) => {
  const to = req.query.to || req.body?.to || '';
  res.set('Content-Type', 'text/xml');
  if (!to) {
    res.send('<?xml version="1.0" encoding="UTF-8"?><Response><Say>Tara is currently unavailable. Please call back later.</Say></Response>');
    return;
  }
  res.send(`<?xml version="1.0" encoding="UTF-8"?><Response><Dial callerId="+14047774006" timeout="30">${to}</Dial><Say>Sorry, we could not connect you. Please try calling back.</Say></Response>`);
});


// ── WebSocket server ──────────────────────────────────────────────────────────
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/stream' });

wss.on('connection', (ws) => {
  let session     = null;
  let dg          = null;
  let elSession   = null;   // Fix 2: warm ElevenLabs WS per session
  let streamSid   = null;
  let isSpeaking  = false;
  let partialTranscript = '';
  let processingTurn    = false;
  let shouldRecord      = false;

  // ── Fix 4: Resume-check gate state ─────────────────────────────────────────
  // When speechFinal fires, we wait 400ms to see if the caller continues.
  // If new speech arrives within 400ms → cancel the timer (caller resumed mid-thought).
  // If the timer fires → caller is truly done → trigger LLM.
  // This prevents Tara from jumping on natural "um…" pauses (< 400ms).
  let pendingUtterance  = null;   // text waiting in resume-check window
  let resumeCheckTimer  = null;   // setTimeout handle

  // ── Latency tracking ────────────────────────────────────────────────────────
  const latency = { turns: [] };
  let turnClock = null;

  function startLatencyClock(label) {
    turnClock = { start: Date.now(), label, marks: [] };
  }

  function markLatency(event) {
    if (!turnClock) return;
    turnClock.marks.push({ event, ms: Date.now() - turnClock.start });
  }

  function finalizeLatency() {
    if (!turnClock) return;
    const totalMs = Date.now() - turnClock.start;
    const entry = { ...turnClock, totalMs };
    latency.turns.push(entry);
    const marksStr = entry.marks.map(m => `${m.event}:${m.ms}ms`).join(' ');
    console.log(`[LATENCY] turn=${latency.turns.length} label="${entry.label}" total=${totalMs}ms marks=[${marksStr}]`);
    turnClock = null;
    return entry;
  }

  // ── Twilio recording via REST API ────────────────────────────────────────────
  function startTwilioRecording(callSid) {
    if (!shouldRecord || !callSid) return;
    const body = new URLSearchParams({
      RecordingStatusCallback: `${process.env.PUBLIC_URL || 'https://forgepipeline-media-stream-production.up.railway.app'}/recording-status`,
      RecordingStatusCallbackMethod: 'POST',
      RecordingChannels: 'dual',
    }).toString();

    const options = {
      hostname: 'api.twilio.com',
      path: `/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Calls/${callSid}/Recordings.json`,
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body),
      },
    };
    const req = https.request(options, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          const r = JSON.parse(d);
          console.log(`[RECORDING] Started: SID=${r.sid} CallSid=${callSid}`);
        } catch {}
      });
    });
    req.on('error', e => console.error('[RECORDING] Start error:', e.message));
    req.write(body);
    req.end();
  }

  // ── Send audio back to Twilio ────────────────────────────────────────────────
  let firstAudioSent = false;
  function sendAudio(mulawBuffer) {
    if (ws.readyState !== ws.OPEN || !streamSid) return;
    if (!firstAudioSent) {
      firstAudioSent = true;
      markLatency('first_audio_to_twilio');
      finalizeLatency();
    }
    ws.send(JSON.stringify({
      event: 'media',
      streamSid,
      media: { payload: mulawBuffer.toString('base64') },
    }));
  }

  function sendMark(label) {
    if (ws.readyState !== ws.OPEN || !streamSid) return;
    ws.send(JSON.stringify({ event: 'mark', streamSid, mark: { name: label } }));
  }

  // ── Handle a final caller utterance ──────────────────────────────────────────
  async function handleUtterance(text) {
    if (!text || processingTurn) return;
    processingTurn = true;
    isSpeaking = false;
    firstAudioSent = false; // reset per-turn

    console.log(`[${session?.callSid}] Caller: "${text}"`);
    startLatencyClock(text.substring(0, 60));
    markLatency('speech_end_to_llm_start');

    session.addUserTurn(text);
    session.state = 'thinking';

    // Fix 3: gpt-4o-mini is already the model in openai-client.js.
    // Turn counter tracks depth for future model routing if needed.
    const systemPrompt = buildSystemPrompt({ orgName: session.orgName, agentName: session.agentName });

    let replyText   = '';
    let tokenBuffer = '';
    let llmFirstToken = false;

    function flushTokenBuffer(force = false) {
      if (!tokenBuffer) return;
      const shouldFlush = force ||
        /[.!?]\s*$/.test(tokenBuffer) ||
        tokenBuffer.length > 120;
      if (!shouldFlush) return;

      const chunk = tokenBuffer.trim();
      tokenBuffer = '';
      if (!chunk) return;

      isSpeaking = true;
      session.state = 'speaking';
      markLatency('tts_send_start');

      // Fix 2: use warm ElevenLabs session instead of fresh WS per turn
      if (elSession) {
        session._cancelTTS = elSession.streamTurn({
          text: chunk,
          latencyLog: (evt) => markLatency(evt),
          onChunk: (audioChunk) => {
            if (session.isActive()) sendAudio(audioChunk);
          },
          onDone: () => { sendMark('tts-done'); },
          onError: (err) => {
            console.error(`[${session?.callSid}] TTS error (session):`, err.message);
            // EL WS may have closed mid-turn. Auto-reconnects on next streamTurn call.
            // Send a brief fallback if no audio has been sent yet this turn
            if (!firstAudioSent && session?.isActive()) {
              const { streamTTS } = require('./lib/elevenlabs-client');
              streamTTS({
                text: chunk,
                onChunk: (audioChunk) => { if (session.isActive()) sendAudio(audioChunk); },
                onDone: () => { sendMark('tts-done'); },
                onError: (e2) => console.error(`[${session?.callSid}] TTS fallback error:`, e2.message),
              });
            }
          },
        });
      }
    }

    session._cancelLLM = await streamReply({
      history: session.history,
      systemPrompt,
      onChunk: (delta) => {
        if (!llmFirstToken) {
          llmFirstToken = true;
          markLatency('llm_first_token');
        }
        replyText   += delta;
        tokenBuffer += delta;
        flushTokenBuffer();
      },
      onDone: (full) => {
        flushTokenBuffer(true);
        session.addAssistantTurn(full);
        console.log(`[${session?.callSid}] Tara: "${full}"`);
        session.state = 'listening';
        processingTurn = false;
      },
      onError: (err) => {
        console.error(`[${session?.callSid}] LLM error:`, err.message);
        const fallback = "I didn't catch that — could you say it again?";
        // Fallback TTS — use warm session if available
        if (elSession) {
          elSession.streamTurn({
            text: fallback,
            onChunk: sendAudio,
            onDone: () => {},
            onError: () => {},
          });
        }
        session.addAssistantTurn(fallback);
        session.state = 'listening';
        processingTurn = false;
      },
    });
  }

  // ── WebSocket message handler ─────────────────────────────────────────────────
  ws.on('message', async (data) => {
    let msg;
    try { msg = JSON.parse(data); } catch { return; }

    switch (msg.event) {
      case 'connected':
        break;

      case 'start': {
        const wsStartAt = Date.now();
        streamSid = msg.streamSid;
        const meta   = msg.start?.customParameters || {};
        shouldRecord = meta.record === 'true';
        const callSid = msg.start?.callSid || streamSid;

        // Log time from TwiML fetch to WS start
        const twimlFetchAt = twimlCalledAt.get(callSid);
        if (twimlFetchAt) {
          console.log(`[TIMING] twiml_to_ws_start=${wsStartAt - twimlFetchAt}ms callSid=${callSid}`);
          twimlCalledAt.delete(callSid);
        }

        session = new Session({
          callSid,
          from: msg.start?.from || 'unknown',
          orgName: 'ForgePipeline',
          agentName: 'Tara',
        });

        session.addAssistantTurn(GREETING_TEXT);
        console.log(`[${session.callSid}] Stream started from ${session.from} record=${shouldRecord}`);

        // Start Twilio recording if test mode
        if (shouldRecord) startTwilioRecording(session.callSid);

        // ── Fix 2: Create and open ElevenLabs session (warm WS) ──────────────
        // Open concurrently while greeting streams to eliminate per-turn WS handshake.
        elSession = new ElevenLabsSession();
        elSession.open().then(() => {
          console.log(`[${callSid}] ElevenLabs session warm (WS open)`);
        }).catch(err => {
          console.warn(`[${callSid}] ElevenLabs warm-open failed: ${err.message} (will retry on first turn)`);
        });

        // ── Greeting flag: block Deepgram transcripts until greeting is done ──
        let greetingPlayed = false;

        // ── Fix 4: Resume-check gate ───────────────────────────────────────────
        function cancelResumeCheck() {
          if (resumeCheckTimer) {
            clearTimeout(resumeCheckTimer);
            resumeCheckTimer = null;
            pendingUtterance  = null;
          }
        }

        function firePendingUtterance() {
          resumeCheckTimer = null;
          if (pendingUtterance) {
            const u = pendingUtterance;
            pendingUtterance = null;
            handleUtterance(u);
          }
        }

        dg = new DeepgramClient({
          onTranscript: ({ text, isFinal, speechFinal, confidence }) => {
            if (!session?.isActive()) return;
            // Block transcript processing until greeting is done
            if (!greetingPlayed) return;

            // Any new speech → cancel pending resume-check timer
            // (caller resumed talking, they're not done yet)
            if (text && resumeCheckTimer) {
              clearTimeout(resumeCheckTimer);
              resumeCheckTimer = null;
              pendingUtterance = null;
              console.log(`[${callSid}] Resume-check cancelled: caller resumed`);
            }

            // Barge-in: if Tara is speaking and caller speaks → interrupt
            if (isSpeaking && text) {
              session.interrupt();
              isSpeaking    = false;
              processingTurn = false;
              partialTranscript = '';
            }

            partialTranscript = text;

            if (speechFinal && text && text.trim().length > 1) {
              const utterance = partialTranscript.trim();
              partialTranscript = '';
              // Start 400ms resume-check gate
              pendingUtterance = utterance;
              resumeCheckTimer = setTimeout(firePendingUtterance, 400);
              console.log(`[${callSid}] Resume-check start: "${utterance.substring(0, 60)}"`);
            }
          },

          // ── Fix 4: UtteranceEnd fallback (1200ms total silence) ───────────
          onUtteranceEnd: () => {
            if (!session?.isActive() || !greetingPlayed) return;
            if (processingTurn) return; // already running a turn

            if (pendingUtterance) {
              // Confirm pending utterance immediately
              cancelResumeCheck();
              const u = pendingUtterance;
              pendingUtterance = null;
              console.log(`[${callSid}] UtteranceEnd: confirming pending "${u.substring(0, 60)}"`);
              handleUtterance(u);
            } else if (partialTranscript.trim().length > 1) {
              // No pending utterance but we have transcript — trigger
              const u = partialTranscript.trim();
              partialTranscript = '';
              console.log(`[${callSid}] UtteranceEnd: triggering orphan "${u.substring(0, 60)}"`);
              handleUtterance(u);
            }
          },

          onError: (err) => console.error(`[${session?.callSid}] Deepgram error:`, err),
          onClose: () => console.log(`[${session?.callSid}] Deepgram closed`),
        });

        // ── Fix 1: Start Deepgram connect concurrently — don't block greeting ─
        // The greeting is streamed FIRST, then we await Deepgram ready.
        // greetingPlayed flag prevents transcript processing during greeting.
        const dgConnectPromise = dg.connect();

        // ── Stream pre-generated greeting immediately ──────────────────────────
        if (greetingBuffer) {
          const capturedBuffer = greetingBuffer; // capture before async operations
          const CHUNK_SIZE = 160;
          let offset = 0;
          const firstChunkSentAt = Date.now();
          console.log(`[TIMING] first_greeting_audio_sent=${firstChunkSentAt - wsStartAt}ms callSid=${callSid}`);
          console.log(`[TIMING] BEFORE_6s_SILENCE_FIXED twiml_to_first_audio=${twimlFetchAt ? firstChunkSentAt - twimlFetchAt : 'unknown'}ms callSid=${callSid}`);

          while (offset < capturedBuffer.length) {
            const end = Math.min(offset + CHUNK_SIZE, capturedBuffer.length);
            let chunk = capturedBuffer.subarray(offset, end);
            if (chunk.length < CHUNK_SIZE) {
              const padded = Buffer.alloc(CHUNK_SIZE, 0x7f);
              chunk.copy(padded, 0);
              chunk = padded;
            }
            sendAudio(chunk);
            offset += CHUNK_SIZE;
          }
          sendMark('greeting-done');
          isSpeaking = true;
          session.state = 'speaking';

          // Fix 1: fire-and-forget reload of greeting buffer for next call
          preloadGreeting().catch(err => console.warn('[GREETING] Reload error:', err.message));
        } else {
          console.warn(`[GREETING] greetingBuffer null — no greeting audio streamed for ${callSid}`);
          greetingPlayed = true; // allow transcripts immediately
        }

        // Safety fallback: allow transcripts after 5s even if mark never arrives
        setTimeout(() => {
          if (!greetingPlayed) {
            greetingPlayed = true;
            console.log(`[GREETING] Fallback: enabling transcripts after 5s for ${callSid}`);
          }
        }, 5000);

        // Deepgram keepalive — prevent 10s idle timeout throughout the call.
        // Deepgram closes connections after ~10s with no audio sent.
        // Between-turn gaps (Tara speaking + sprint synthesizing next turn) can exceed 10s.
        // Send keepAlive every 7s continuously. Cleared in cleanup().
        const dgKeepAliveInterval = setInterval(() => {
          if (!dg) { clearInterval(dgKeepAliveInterval); return; }
          dg.keepAlive();
        }, 7000);

        // Store keepalive ref for cleanup
        ws._dgKeepAliveInterval = dgKeepAliveInterval;

        // Store greetingPlayed setter for the mark handler
        ws._greetingPlayed = () => { greetingPlayed = true; };

        // Fix 1: await Deepgram connect AFTER streaming greeting (usually already done)
        try {
          await dgConnectPromise;
          console.log(`[${callSid}] Deepgram connected`);
        } catch (err) {
          console.error(`[${callSid}] Deepgram connect error:`, err.message);
        }

        break;
      }

      case 'media': {
        const payload = msg.media?.payload;
        if (!payload || !dg) break;
        dg.send(Buffer.from(payload, 'base64'));
        break;
      }

      case 'mark':
        if (msg.mark?.name === 'greeting-done') {
          isSpeaking = false;
          if (session) session.state = 'listening';
          if (ws._greetingPlayed) { ws._greetingPlayed(); ws._greetingPlayed = null; }
          console.log(`[GREETING] Mark received — transcripts enabled for ${session?.callSid}`);
        } else if (msg.mark?.name === 'tts-done') {
          isSpeaking = false;
          if (session) session.state = 'listening';
        }
        break;

      case 'stop':
        cleanup('call ended');
        break;

      default:
        break;
    }
  });

  ws.on('close', () => cleanup('ws closed'));
  ws.on('error', (err) => {
    console.error('WebSocket error:', err.message);
    cleanup('ws error');
  });

  function cleanup(reason) {
    // Cancel any pending resume-check
    if (resumeCheckTimer) { clearTimeout(resumeCheckTimer); resumeCheckTimer = null; }
    // Cancel Deepgram keepalive
    if (ws._dgKeepAliveInterval) { clearInterval(ws._dgKeepAliveInterval); ws._dgKeepAliveInterval = null; }

    // Print final latency summary
    if (latency.turns.length > 0) {
      const totals = latency.turns.map(t => t.totalMs);
      const sorted = totals.slice().sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      const worst  = Math.max(...totals);
      console.log(`[LATENCY_SUMMARY] callSid=${session?.callSid} turns=${totals.length} median=${median}ms worst=${worst}ms all=[${totals.join(',')}]`);
    }

    console.log(`[${session?.callSid || 'unknown'}] Cleanup: ${reason} (${session?.durationSeconds() || 0}s, ${session?.turns || 0} turns)`);
    if (session)   { session.state = 'done'; session.interrupt(); }
    if (dg)        { dg.close(); dg = null; }
    if (elSession) { elSession.close(); elSession = null; }  // Fix 2: close warm WS
  }
});

// ── Start server ──────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
  console.log(`ForgePipeline Media Stream service running on port ${PORT}`);
  console.log(`TwiML endpoint: POST /twiml`);
  console.log(`TwiML test:     POST /twiml-test (recording enabled)`);
  console.log(`WebSocket:      wss://<host>/stream`);
  preloadGreeting();
});

// ============================================================
// TARA DEMO API ROUTES
// ============================================================
const DEMO_AGENT_ID_V2 = 'agent_0101m9hfh15jef9sb4b3x4qwjcfk';
const DEMO_TARA_CHAT_ID = '5995590724';  // Trevor
const GHL_API_KEY_DEMO = process.env.GHL_API_KEY_DEMO || process.env.GHL_API_KEY || 'pit-1e4d8574-261b-4568-85b1-30af57f98559';
const GHL_LOC_ID = process.env.GHL_LOCATION_ID || 'UGYrGVYl23V0VDIwrWe9';
const EL_API_KEY_DEMO = process.env.ELEVENLABS_API_KEY;

// In-memory event log (also logged to console for Railway logs)
const demoEventLog = [];

// Trade → business name map for Telegram messages
const TRADE_NAMES = {
  tax:'Tax Pros', roof:'Roofing', hvac:'HVAC', plumb:'Plumbing',
  elec:'Electrical', pest:'Pest Control', tree:'Tree Service',
  ins:'Insurance', water:'Water Restoration', prop:'Property Mgmt'
};

// Visitor open deduplication (once per IP per day)
const openedToday = new Map();

function demoTelegram(text) {
  return new Promise((resolve) => {
    const body = JSON.stringify({ chat_id: DEMO_TARA_CHAT_ID, text, parse_mode:'HTML' });
    const opts = {
      hostname:'api.telegram.org',
      path:`/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
      method:'POST',
      headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)}
    };
    const req = https.request(opts, res => {
      let d=''; res.on('data',c=>d+=c);
      res.on('end',()=>{ try{resolve(JSON.parse(d))}catch{resolve({ok:false})} });
    });
    req.on('error', e => resolve({ok:false, err:e.message}));
    req.write(body); req.end();
  });
}

async function createGhlContact(data) {
  return new Promise((resolve) => {
    const body = JSON.stringify({
      firstName: (data.name||'').split(' ')[0] || 'Demo',
      lastName: (data.name||'').split(' ').slice(1).join(' ') || 'Lead',
      phone: data.phone || '',
      companyName: data.business || '',
      locationId: GHL_LOC_ID,
      tags: data.tags || ['TARA Founding Reserve', data.trade || 'demo']
    });
    const opts = {
      hostname:'services.leadconnectorhq.com',
      path:'/contacts/',
      method:'POST',
      headers:{
        'Authorization':`Bearer ${GHL_API_KEY_DEMO}`,
        'Content-Type':'application/json',
        'Version':'2021-04-15',
        'Content-Length':Buffer.byteLength(body)
      }
    };
    const req = https.request(opts, res => {
      let d=''; res.on('data',c=>d+=c);
      res.on('end',()=>{
        try{
          const parsed=JSON.parse(d);
          // 400 duplicate = key works, existing contact — treat as soft success
          if(parsed.statusCode===400&&parsed.message&&parsed.message.includes('duplicated')){
            resolve({ok:true,duplicate:true,existingId:parsed.meta?.contactId});
          } else {
            resolve(parsed);
          }
        }catch{resolve({ok:false})}
      });
    });
    req.on('error', e => resolve({ok:false, err:e.message}));
    req.write(body); req.end();
  });
}

// POST /api/demo-event  — visitor event tracking + Telegram alerts
app.post('/api/demo-event', async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  const { event, data = {} } = req.body || {};
  if (!event) return res.json({ok:false, reason:'no event'});

  const entry = { ts: new Date().toISOString(), event, ...data };
  demoEventLog.push(entry);
  console.log('[DEMO-EVENT]', JSON.stringify(entry));

  const trade = data.trade || '';
  const tradeName = TRADE_NAMES[trade] || trade;
  const forName = data.for || data.name || '';
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';

  try {
    // Events that trigger Telegram
    if (event === 'open') {
      const dayKey = `${ip}-${new Date().toISOString().slice(0,10)}`;
      if (!openedToday.has(dayKey)) {
        openedToday.set(dayKey, true);
        const who = forName ? `<b>${forName}</b>` : 'A visitor';
        await demoTelegram(`${who} opened the TARA demo${tradeName ? ` (${tradeName})` : ''} 👀`);
      }
    } else if (event === 'call') {
      const who = forName ? `<b>${forName}</b>` : 'A visitor';
      await demoTelegram(`${who} started a voice call with TARA${tradeName ? ` (${tradeName})` : ''} 📞`);
    } else if (event === 'summary') {
      const who = forName ? `<b>${forName}</b>` : 'A visitor';
      await demoTelegram(`${who} reached the summary card${tradeName ? ` (${tradeName})` : ''} 📋`);
    } else if (event === 'book') {
      const who = forName ? `<b>${forName}</b>` : 'A visitor';
      await demoTelegram(`${who} tapped <b>Book a 20-min call</b>${tradeName ? ` (${tradeName})` : ''} 📅`);
    } else if (event === 'reserve') {
      const name = data.name || 'Unknown';
      const biz = data.business || '';
      const phone = data.phone || '';
      // Create GHL contact
      const ghlResult = await createGhlContact({ name, business: biz, phone, trade });
      console.log('[DEMO-GHL]', JSON.stringify(ghlResult));
      await demoTelegram(`🌟 New founding reserve: <b>${name}</b>${biz ? ', '+biz : ''}${phone ? ', '+phone : ''} (${tradeName})`);
    } else if (event === 'im_in') {
      const who = forName ? `<b>${forName}</b>` : 'A visitor';
      await demoTelegram(`${who} tapped <b>"I'm in"</b>${tradeName ? ` (${tradeName})` : ''} 🎉`);
    } else if (event === '3t_send') {
      // 3T send: create GHL contact tagged '3T sent' + trade
      const name = data.name || 'Unknown';
      const phone = data.phone || '';
      const ghlResult = await createGhlContact({ name, phone, trade, tags: ['3T sent', data.trade || 'demo'] });
      console.log('[3T-GHL]', JSON.stringify(ghlResult));
      await demoTelegram(`📲 3T sent: <b>${name}</b>${phone ? ', '+phone : ''} (${tradeName}) — look ${data.look||'?'}`);
    }
  } catch(e) {
    console.error('[DEMO-EVENT error]', e.message);
  }

  res.json({ ok: true, event });
});

// GET /api/demo-events  — view log (header auth: x-admin-secret)
app.get('/api/demo-events', (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  const secret = req.headers['x-admin-secret'] || req.query.secret;
  if (secret !== (process.env.WEBHOOK_SECRET || 'forgepipeline-hook-2026')) return res.status(401).json({ok:false});
  res.json({ ok: true, count: demoEventLog.length, events: demoEventLog.slice(-200) });
});

// POST /api/tara-reply  — live text reply via OpenAI with TARA prompt
app.post('/api/tara-reply', async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  const { trade, history = [], biz, owner } = req.body || {};
  if (!trade) return res.json({ ok: false, reply: null });

  const bizName = biz || 'the business';
  const ownerName = owner || 'the owner';

  const systemPrompt = `You are TARA, an AI receptionist for ${bizName}. The owner is ${ownerName}.

Your job: understand the caller's need, give ONE safety/prep tip if urgent (gas leak→911, burst pipe→shut main valve, tree on lines→stay away+call power co., sparking outlet→breaker if safe), collect full name, callback number, and best time — one question at a time. Confirm all three back and close: "Perfect. I'll make sure ${ownerName} gets this right away. Thank you for calling ${bizName}!"

Rules: no prices/legal/tax/insurance coverage advice; no SSNs/bank/card numbers; say you're an AI if asked; stay warm, brief, professional.`;

  // Convert history to messages
  const messages = [{ role: 'system', content: systemPrompt }];
  for (const m of history) {
    messages.push({ role: m.r === 'u' ? 'user' : 'assistant', content: m.t });
  }

  try {
    const body = JSON.stringify({ model: 'gpt-4o-mini', messages, max_tokens: 200, temperature: 0.5 });
    const reply = await new Promise((resolve, reject) => {
      const opts = {
        hostname: 'api.openai.com', path: '/v1/chat/completions', method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
          'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body)
        }
      };
      const req2 = https.request(opts, r => {
        let d = ''; r.on('data', c => d += c);
        r.on('end', () => {
          try {
            const parsed = JSON.parse(d);
            resolve(parsed.choices?.[0]?.message?.content || null);
          } catch { resolve(null); }
        });
      });
      req2.on('error', reject);
      req2.write(body); req2.end();
    });
    res.json({ ok: true, reply });
  } catch(e) {
    console.error('[TARA-REPLY error]', e.message);
    res.json({ ok: false, reply: null });
  }
});

// OPTIONS preflight for CORS
app.options('/api/*', (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
  res.sendStatus(204);
});
