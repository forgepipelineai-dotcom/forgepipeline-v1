'use strict';

const https = require('https');

/**
 * Streams TTS from ElevenLabs Flash v2.5 (Bella voice by default).
 * Returns audio as a stream of Buffer chunks (mp3), which the caller
 * converts to mulaw before sending to Twilio.
 *
 * Uses the streaming endpoint: POST /v1/text-to-speech/:voice_id/stream
 */
function streamTTS({ text, voiceId, onChunk, onDone, onError }) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voice = voiceId || process.env.ELEVENLABS_VOICE_ID || 'hpp4J3VqNfWAUOO0d1Us'; // Bella

  const body = JSON.stringify({
    text,
    model_id: 'eleven_flash_v2_5',
    voice_settings: {
      stability: 0.55,
      similarity_boost: 0.75,
      style: 0.4,
      use_speaker_boost: true,
    },
    output_format: 'ulaw_8000', // native mulaw 8kHz — no transcoding needed
  });

  const options = {
    hostname: 'api.elevenlabs.io',
    path: `/v1/text-to-speech/${voice}/stream`,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'xi-api-key': apiKey,
      'Accept': 'audio/x-mulaw',
      'Content-Length': Buffer.byteLength(body),
    },
  };

  let cancelled = false;
  const req = https.request(options, (res) => {
    if (res.statusCode !== 200) {
      let err = '';
      res.on('data', (d) => { err += d; });
      res.on('end', () => onError?.(new Error(`ElevenLabs ${res.statusCode}: ${err}`)));
      return;
    }
    res.on('data', (chunk) => {
      if (!cancelled) onChunk?.(chunk);
    });
    res.on('end', () => {
      if (!cancelled) onDone?.();
    });
    res.on('error', (e) => {
      if (!cancelled) onError?.(e);
    });
  });

  req.on('error', (e) => {
    if (!cancelled) onError?.(e);
  });

  req.write(body);
  req.end();

  return () => {
    cancelled = true;
    req.destroy();
  };
}

module.exports = { streamTTS };
