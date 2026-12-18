// ForgePipeline AI — Trevor Conference Bridge
// POST /api/conference/start
//
// Called by the EL ConvAI agent via a webhook tool when a caller asks to speak
// with Trevor directly. Creates a Twilio Conference, bridges the caller in, and
// dials Trevor's cell. If Trevor doesn't answer in 20 seconds, hangs up the
// outbound leg, texts Trevor the lead info, and returns {status: "no_answer"}.
//
// EL agent reads the status and responds accordingly:
//   "connected"  → Tara: "Trevor is on the line."
//   "no_answer"  → Tara: "Trevor isn't available right now. I've texted him your info..."

import { NextRequest, NextResponse } from 'next/server';

const TWILIO_SID = process.env.TWILIO_ACCOUNT_SID ?? '';
const TWILIO_TOKEN = process.env.TWILIO_AUTH_TOKEN ?? '';
const TREVOR_CELL = '+14043886888';
const OWNER_ALERT_SERVICE = 'MGe64a80f6397a71a1ecd155b107e80ff2'; // LOW_VOLUME verified
const CONFERENCE_FROM = '+14709343444'; // FP Sales line

function twilioAuth() {
  return 'Basic ' + Buffer.from(`${TWILIO_SID}:${TWILIO_TOKEN}`).toString('base64');
}

async function twilioPost(path: string, params: Record<string, string>) {
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${TWILIO_SID}/${path}`, {
    method: 'POST',
    headers: {
      'Authorization': twilioAuth(),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(params).toString(),
  });
  return r.json();
}

async function sendTrevorAlert(callerName: string | null, callerPhone: string | null, conversationId: string | null) {
  const name = callerName || 'Caller';
  const phone = callerPhone
    ? callerPhone.replace('+1', '').replace(/^(\d{3})(\d{3})(\d{4})$/, '$1-$2-$3')
    : '—';
  const body = [
    `New lead · ${name} · ${phone}`,
    `Urgent: Asked to speak with you directly`,
    `Callback: ASAP`,
    `View: https://app.forgepipelineai.com/portal`,
  ].join('\n');

  await fetch(`https://api.twilio.com/2010-04-01/Accounts/${TWILIO_SID}/Messages.json`, {
    method: 'POST',
    headers: {
      'Authorization': twilioAuth(),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      To: TREVOR_CELL,
      MessagingServiceSid: OWNER_ALERT_SERVICE,
      Body: body,
    }).toString(),
  }).catch(err => console.error('[conference] Trevor SMS failed:', err));
}

export async function POST(req: NextRequest) {
  if (!TWILIO_SID || !TWILIO_TOKEN) {
    return NextResponse.json({ error: 'Twilio not configured' }, { status: 500 });
  }

  let body: {
    call_sid?: string;
    conversation_id?: string;
    caller_name?: string;
    caller_phone?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { call_sid, conversation_id, caller_name, caller_phone } = body;
  const conferenceName = `fp-trevor-${conversation_id ?? Date.now()}`;

  // ── Step 1: Redirect the caller's existing call leg into the conference ──
  // The caller's call SID comes from EL via the conversation metadata.
  if (call_sid) {
    const conferenceTwiML = `<Response><Dial><Conference beep="false" waitUrl="" startConferenceOnEnter="true" endConferenceOnExit="false">${conferenceName}</Conference></Dial></Response>`;
    await twilioPost(`Calls/${call_sid}.json`, {
      Twiml: conferenceTwiML,
    }).catch(err => console.error('[conference] caller leg redirect failed:', err));
  }

  // ── Step 2: Dial Trevor's cell with press-1 whisper ──
  // The whisper URL plays a message and requires Trevor to press 1.
  // Voicemail will time out the Gather and hang up — never joins the conference.
  const whisperUrl = `https://app.forgepipelineai.com/api/conference/whisper?conf=${encodeURIComponent(conferenceName)}`;
  const outboundCall = await twilioPost('Calls.json', {
    To: TREVOR_CELL,
    From: CONFERENCE_FROM,
    Url: whisperUrl,
    Method: 'GET',
    Timeout: '20', // ring for 20 seconds before whisper plays
    StatusCallback: `https://app.forgepipelineai.com/api/conference/status?conf=${encodeURIComponent(conferenceName)}&conv=${encodeURIComponent(conversation_id ?? '')}`,
    StatusCallbackEvent: 'completed',
    StatusCallbackMethod: 'POST',
  }).catch(err => {
    console.error('[conference] Trevor outbound call failed:', err);
    return null;
  });

  if (!outboundCall || outboundCall.status === 'failed') {
    // Trevor call failed immediately — send alert and return no_answer
    await sendTrevorAlert(caller_name ?? null, caller_phone ?? null, conversation_id ?? null);
    return NextResponse.json({
      status: 'no_answer',
      message: 'Could not reach Trevor. Lead text sent.',
    });
  }

  // Poll for Trevor's call status (up to 25 seconds)
  const trevorSid = outboundCall.sid as string;
  let trevorStatus = outboundCall.status as string;
  const deadline = Date.now() + 25_000;

  while (Date.now() < deadline && !['in-progress', 'completed', 'busy', 'no-answer', 'failed', 'canceled'].includes(trevorStatus)) {
    await new Promise(r => setTimeout(r, 2000));
    const statusCheck = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_SID}/Calls/${trevorSid}.json`,
      { headers: { 'Authorization': twilioAuth() } }
    ).then(r => r.json()).catch(() => ({ status: 'unknown' }));
    trevorStatus = (statusCheck as { status: string }).status;
  }

  if (trevorStatus === 'in-progress') {
    return NextResponse.json({
      status: 'connected',
      message: 'Trevor is on the line.',
      conference: conferenceName,
      trevorCallSid: trevorSid,
    });
  }

  // Trevor didn't answer — text him and return no_answer
  await sendTrevorAlert(caller_name ?? null, caller_phone ?? null, conversation_id ?? null);

  // Cancel the outbound leg if still ringing
  await twilioPost(`Calls/${trevorSid}.json`, { Status: 'canceled' })
    .catch(() => null);

  return NextResponse.json({
    status: 'no_answer',
    message: 'Trevor did not answer. Lead text sent.',
    conference: conferenceName,
  });
}
