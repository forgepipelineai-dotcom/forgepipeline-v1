'use strict';

const WebSocket = require('ws');

/**
 * Streams TTS from ElevenLabs Flash v2.5 via WebSocket (stream-input API).
 * Returns raw μ-law 8kHz mono audio in 160-byte (20ms) chunks.
 *
 * ROOT CAUSE FIX (2026-11-30):
 *   The HTTP /stream endpoint ignores output_format and always returns audio/mpeg
 *   (ID3 header + MP3). Sending those bytes to Twilio as μ-law = loud static.
 *   The WebSocket stream-input endpoint respects output_format=ulaw_8000.
 *   Evidence: HTTP /stream returned content-type: audio/mpeg with 0x494433 (ID3)
 *   header when requesting ulaw_8000 and pcm_16000.
 *
 * Returns a cancel function.
 */
function streamTTS({ text, voiceId, onChunk, onDone, onError, latencyLog }) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voice = voiceId || process.env.ELEVENLABS_VOICE_ID || 'hpp4J3VqNfWAUOO0d1Us';

  // 20ms of μ-law at 8kHz = 160 bytes. Twilio expects consistent chunk sizes.
  const CHUNK_SIZE = 160;
  let accumBuffer = Buffer.alloc(0);
  let cancelled = false;
  let firstChunkSeen = false;
  let isFinalReceived = false;

  // optimize_streaming_latency=4 = maximum latency optimization (may reduce quality slightly)
  const wsUrl =
    `wss://api.elevenlabs.io/v1/text-to-speech/${voice}/stream-input` +
    `?model_id=eleven_flash_v2_5&output_format=ulaw_8000&optimize_streaming_latency=4`;

  const ws = new WebSocket(wsUrl, { headers: { 'xi-api-key': apiKey } });

  ws.on('open', () => {
    if (cancelled) { ws.close(); return; }

    // 1. BOS message with voice settings
    ws.send(JSON.stringify({
      text: ' ',
      voice_settings: {
        stability: 0.55,
        similarity_boost: 0.75,
        style: 0.4,
        use_speaker_boost: true,
      },
      generation_config: {
        // ElevenLabs sends audio when it has accumulated this many chars of text
        chunk_length_schedule: [50, 120, 160, 250],
      },
    }));

    // 2. Actual text to synthesize
    ws.send(JSON.stringify({ text, flush: true }));

    // 3. EOS
    ws.send(JSON.stringify({ text: '' }));
  });

  ws.on('message', (raw) => {
    if (cancelled) return;

    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.error) {
      onError?.(new Error(`ElevenLabs WS error: ${JSON.stringify(msg.error)}`));
      ws.close();
      return;
    }

    if (msg.audio) {
      const incoming = Buffer.from(msg.audio, 'base64');

      if (!firstChunkSeen) {
        firstChunkSeen = true;
        latencyLog?.('tts_first_chunk_received');
      }

      accumBuffer = Buffer.concat([accumBuffer, incoming]);

      // Emit in exact 160-byte Twilio chunks
      while (accumBuffer.length >= CHUNK_SIZE) {
        const chunk = Buffer.from(accumBuffer.subarray(0, CHUNK_SIZE));
        accumBuffer = accumBuffer.subarray(CHUNK_SIZE);
        if (!cancelled) onChunk?.(chunk);
      }
    }

    if (msg.isFinal) {
      isFinalReceived = true;
      // Flush any remaining bytes (< 160 bytes, pad with silence = 0x7F for μ-law)
      if (accumBuffer.length > 0 && !cancelled) {
        // Pad to 160 bytes with μ-law silence (0x7F)
        const padded = Buffer.alloc(CHUNK_SIZE, 0x7f);
        accumBuffer.copy(padded, 0);
        onChunk?.(padded);
        accumBuffer = Buffer.alloc(0);
      }
      if (!cancelled) onDone?.();
      ws.close();
    }
  });

  ws.on('error', (err) => {
    if (!cancelled) onError?.(err);
  });

  ws.on('close', () => {
    // Safety flush if isFinal was never received
    if (!isFinalReceived && accumBuffer.length > 0 && !cancelled) {
      onChunk?.(accumBuffer);
      onDone?.();
    }
  });

  return () => {
    cancelled = true;
    try { ws.close(); } catch {}
  };
}

/**
 * Generates greeting audio as a single Buffer (μ-law 8kHz).
 * Used to pre-generate the greeting on startup and stream it
 * immediately on WebSocket connect — avoiding the <Say> latency gap.
 *
 * Returns a Promise<Buffer> with the complete audio.
 */
async function generateGreeting(text, voiceId) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voice = voiceId || process.env.ELEVENLABS_VOICE_ID || 'hpp4J3VqNfWAUOO0d1Us';

  return new Promise((resolve, reject) => {
    const wsUrl =
      `wss://api.elevenlabs.io/v1/text-to-speech/${voice}/stream-input` +
      `?model_id=eleven_flash_v2_5&output_format=ulaw_8000&optimize_streaming_latency=4`;

    const ws = new WebSocket(wsUrl, { headers: { 'xi-api-key': apiKey } });
    const chunks = [];
    let finished = false;

    ws.on('open', () => {
      ws.send(JSON.stringify({
        text: ' ',
        voice_settings: {
          stability: 0.55,
          similarity_boost: 0.75,
          style: 0.4,
          use_speaker_boost: true,
        },
        generation_config: {
          chunk_length_schedule: [50, 120, 160, 250],
        },
      }));
      ws.send(JSON.stringify({ text, flush: true }));
      ws.send(JSON.stringify({ text: '' }));
    });

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }

      if (msg.error) {
        if (!finished) { finished = true; reject(new Error(`ElevenLabs: ${JSON.stringify(msg.error)}`)); }
        ws.close();
        return;
      }

      if (msg.audio) {
        chunks.push(Buffer.from(msg.audio, 'base64'));
      }

      if (msg.isFinal) {
        finished = true;
        ws.close();
        resolve(Buffer.concat(chunks));
      }
    });

    ws.on('error', (err) => {
      if (!finished) { finished = true; reject(err); }
    });

    ws.on('close', () => {
      // Safety resolve if isFinal never arrived
      if (!finished) {
        finished = true;
        if (chunks.length > 0) resolve(Buffer.concat(chunks));
        else reject(new Error('ElevenLabs WS closed without audio'));
      }
    });
  });
}

module.exports = { streamTTS, generateGreeting };
