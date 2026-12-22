export const dynamic = 'force-dynamic';
// Twilio transcription callback — sends recording URL + transcript to Trevor
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => new FormData());
  const recordingUrl = form.get('RecordingUrl') as string ?? '';
  const transcriptionText = form.get('TranscriptionText') as string ?? '(no transcript)';
  const caller = form.get('From') as string ?? 'unknown';

  try {
    const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? '7085847381:AAHbHQeRwJ_3RKBXiM1r1sEZ7f4vab6yg';
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: '5995590724',
        text: `🎙️ PCS Voicemail from ${caller}\n\nTranscript: "${transcriptionText}"\n\nRecording: ${recordingUrl}.mp3`,
      }),
    });
  } catch { /* non-fatal */ }

  return new NextResponse('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', {
    headers: { 'Content-Type': 'text/xml' },
  });
}
