export const dynamic = 'force-dynamic';
// ForgePipeline AI — POST /api/tara/status
// Toggle Tara live (ElevenLabs webhook) or paused (forward to owner cell).

import { NextRequest, NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';

const TWILIO_SID = process.env.TWILIO_ACCOUNT_SID ?? '';
const TWILIO_AUTH = process.env.TWILIO_AUTH_TOKEN ?? '';
const ELEVENLABS_TWILIO_URL = 'https://api.elevenlabs.io/twilio/inbound_call';

function twilioAuth() {
  return 'Basic ' + Buffer.from(`${TWILIO_SID}:${TWILIO_AUTH}`).toString('base64');
}

async function updateTwilioVoiceUrl(phoneSid: string, voiceUrl: string) {
  const url = `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_SID}/IncomingPhoneNumbers/${phoneSid}.json`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: twilioAuth(),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ VoiceUrl: voiceUrl }).toString(),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Twilio update failed ${res.status}: ${text}`);
  }
  return res.json();
}

export async function POST(request: NextRequest) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const org = orgUser.organization;
  let body: { live: boolean };

  try {
    body = (await request.json()) as { live: boolean };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { live } = body;

  // If no phoneSid configured, just return success (Twilio not wired)
  if (!org.twilioPhoneSid) {
    return NextResponse.json({ success: true, live, note: 'No Twilio phone SID configured for this org' });
  }

  try {
    if (live) {
      // Route to ElevenLabs
      await updateTwilioVoiceUrl(org.twilioPhoneSid, ELEVENLABS_TWILIO_URL);
    } else {
      // Route to owner's cell via Railway /twiml-forward endpoint
      const ownerPhone = org.ownerPhone ?? '';
      const RAILWAY_BASE = process.env.RAILWAY_SERVICE_URL ?? 'https://forgepipeline-media-stream-production.up.railway.app';
      const forwardUrl = ownerPhone
        ? `${RAILWAY_BASE}/twiml-forward?to=${encodeURIComponent(ownerPhone)}`
        : ELEVENLABS_TWILIO_URL;
      await updateTwilioVoiceUrl(org.twilioPhoneSid, forwardUrl);
    }

    return NextResponse.json({ success: true, live });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Twilio update failed';
    // Don't block the UI — return partial success
    return NextResponse.json({ success: false, live, error: msg }, { status: 500 });
  }
}
