'use strict';

const WebSocket = require('ws');

const CHUNK_SIZE = 160; // 20ms of μ-law at 8kHz = 160 bytes (Twilio chunk size)

const DEFAULT_VOICE_SETTINGS = {
  stability: 0.55,
  similarity_boost: 0.75,
  style: 0.4,
  use_speaker_boost: true,
};

const DEFAULT_GEN_CONFIG = {
  // ElevenLabs generates audio when it has accumulated this many chars
  chunk_length_schedule: [50, 120, 160, 250],
};

/**
 * ElevenLabsSession — warm WebSocket per call session.
 *
 * Fix 2026-12-01 (Fix 2):
 *   Previously, streamTTS() opened a fresh WS per turn (200–400ms handshake each time).
 *   ElevenLabsSession opens ONE WS at session start (while greeting plays), reuses it
 *   for every Tara turn, and closes on call end.
 *
 * Usage:
 *   const el = new ElevenLabsSession();
 *   await el.open();             // connect + send BOS (non-blocking, fire at session start)
 *   const cancel = el.streamTurn({ text, onChunk, onDone, onError, latencyLog });
 *   el.close();                  // on call end
 *
 * The WS stays open between turns. No re-handshake needed.
 * On unexpected WS close, streamTurn() auto-reconnects for the next turn.
 */
class ElevenLabsSession {
  constructor({ voiceId, apiKey } = {}) {
    this._apiKey   = apiKey   || process.env.ELEVENLABS_API_KEY;
    this._voiceId  = voiceId  || process.env.ELEVENLABS_VOICE_ID || 'hpp4J3VqNfWAUOO0d1Us';
    this._ws       = null;
    this._wsOpen   = false;
    this._closed   = false;        // true when session is permanently done (call ended)
    this._turn     = null;         // active turn callbacks
    this._openP    = null;         // pending open promise (deduplicates parallel open() calls)
  }

  get _wsUrl() {
    return (
      `wss://api.elevenlabs.io/v1/text-to-speech/${this._voiceId}/stream-input` +
      `?model_id=eleven_flash_v2_5&output_format=ulaw_8000&optimize_streaming_latency=4`
    );
  }

  /**
   * Open the WebSocket and send BOS (beginning-of-stream) message.
   * Returns a Promise that resolves when the WS is open.
   * Safe to call multiple times — returns the same pending promise.
   */
  open() {
    if (this._closed) return Promise.reject(new Error('ElevenLabsSession already closed'));
    if (this._wsOpen)  return Promise.resolve();
    if (this._openP)   return this._openP;

    this._openP = new Promise((resolve, reject) => {
      const ws = new WebSocket(this._wsUrl, { headers: { 'xi-api-key': this._apiKey } });
      this._ws = ws;

      ws.once('open', () => {
        // Send BOS to establish voice settings for this connection
        ws.send(JSON.stringify({
          text: ' ',
          voice_settings: DEFAULT_VOICE_SETTINGS,
          generation_config: DEFAULT_GEN_CONFIG,
        }));
        this._wsOpen = true;
        this._openP  = null;
        resolve();
      });

      ws.on('message', (raw) => this._onMessage(raw));

      ws.on('error', (err) => {
        if (!this._wsOpen) {
          this._openP = null;
          reject(err);
        }
        // If already open, _onclose will handle
      });

      ws.on('close', () => {
        this._wsOpen = false;
        this._openP  = null;
        this._ws     = null;
        // If a turn was in progress, fail it so server can recover
        if (this._turn) {
          const t = this._turn;
          this._turn = null;
          t.onError?.(new Error('ElevenLabs WS closed mid-turn'));
        }
      });
    });

    return this._openP;
  }

  _onMessage(raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    const t = this._turn;
    if (!t) return;

    if (msg.error) {
      this._turn = null;
      if (!t.cancelled) t.onError?.(new Error(`ElevenLabs WS error: ${JSON.stringify(msg.error)}`));
      return;
    }

    if (msg.audio) {
      const incoming = Buffer.from(msg.audio, 'base64');

      if (!t.firstChunk) {
        t.firstChunk = true;
        t.latencyLog?.('tts_first_chunk_received');
      }

      t.buf = Buffer.concat([t.buf, incoming]);

      while (t.buf.length >= CHUNK_SIZE) {
        const chunk = Buffer.from(t.buf.subarray(0, CHUNK_SIZE));
        t.buf = t.buf.subarray(CHUNK_SIZE);
        if (!t.cancelled) t.onChunk?.(chunk);
      }
    }

    if (msg.isFinal) {
      // Flush any remaining bytes padded with μ-law silence (0x7F)
      if (t.buf.length > 0 && !t.cancelled) {
        const padded = Buffer.alloc(CHUNK_SIZE, 0x7f);
        t.buf.copy(padded, 0);
        t.onChunk?.(padded);
        t.buf = Buffer.alloc(0);
      }
      if (!t.cancelled) t.onDone?.();
      this._turn = null;
      // WS stays open — ready for next turn
    }
  }

  /**
   * Stream a turn of TTS on the warm WebSocket.
   * Returns a cancel function.
   */
  streamTurn({ text, latencyLog, onChunk, onDone, onError }) {
    if (this._closed) {
      onError?.(new Error('ElevenLabsSession already closed'));
      return () => {};
    }

    let cancelled = false;

    const doStream = async () => {
      // Reconnect if WS was closed between turns
      if (!this._wsOpen) {
        try {
          await this.open();
        } catch (err) {
          if (!cancelled) onError?.(err);
          return;
        }
      }

      if (cancelled || this._closed) return;

      this._turn = {
        onChunk, onDone, onError, latencyLog,
        buf: Buffer.alloc(0),
        firstChunk: false,
        cancelled: false,
      };

      // Reference for external cancel
      const turn = this._turn;

      // Update cancel reference to also set turn.cancelled
      cancel._turn = turn;

      try {
        this._ws.send(JSON.stringify({ text, flush: true }));
      } catch (err) {
        this._turn = null;
        if (!cancelled) onError?.(err);
      }
    };

    const cancel = () => {
      cancelled = true;
      if (cancel._turn) cancel._turn.cancelled = true;
      if (this._turn && this._turn === cancel._turn) this._turn = null;
    };

    doStream().catch((err) => { if (!cancelled) onError?.(err); });

    return cancel;
  }

  /**
   * Close the session. Sends EOS and closes the WS.
   * Call this when the call ends.
   */
  close() {
    this._closed = true;
    if (this._turn) {
      this._turn.cancelled = true;
      this._turn = null;
    }
    if (this._ws && this._wsOpen) {
      try { this._ws.send(JSON.stringify({ text: '' })); } catch {}
      try { this._ws.close(); } catch {}
    }
    this._ws     = null;
    this._wsOpen = false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Legacy function-based API (kept for backward compat / fallback)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * streamTTS — stateless per-turn TTS (opens fresh WS each call).
 * Retained for fallback / non-session contexts.
 * Returns a cancel function.
 */
function streamTTS({ text, voiceId, onChunk, onDone, onError, latencyLog }) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voice  = voiceId || process.env.ELEVENLABS_VOICE_ID || 'hpp4J3VqNfWAUOO0d1Us';

  let accumBuffer    = Buffer.alloc(0);
  let cancelled      = false;
  let firstChunkSeen = false;
  let isFinalReceived = false;

  const wsUrl =
    `wss://api.elevenlabs.io/v1/text-to-speech/${voice}/stream-input` +
    `?model_id=eleven_flash_v2_5&output_format=ulaw_8000&optimize_streaming_latency=4`;

  const ws = new WebSocket(wsUrl, { headers: { 'xi-api-key': apiKey } });

  ws.on('open', () => {
    if (cancelled) { ws.close(); return; }
    ws.send(JSON.stringify({ text: ' ', voice_settings: DEFAULT_VOICE_SETTINGS, generation_config: DEFAULT_GEN_CONFIG }));
    ws.send(JSON.stringify({ text, flush: true }));
    ws.send(JSON.stringify({ text: '' }));
  });

  ws.on('message', (raw) => {
    if (cancelled) return;
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.error) { onError?.(new Error(`ElevenLabs WS error: ${JSON.stringify(msg.error)}`)); ws.close(); return; }

    if (msg.audio) {
      const incoming = Buffer.from(msg.audio, 'base64');
      if (!firstChunkSeen) { firstChunkSeen = true; latencyLog?.('tts_first_chunk_received'); }
      accumBuffer = Buffer.concat([accumBuffer, incoming]);
      while (accumBuffer.length >= CHUNK_SIZE) {
        const chunk = Buffer.from(accumBuffer.subarray(0, CHUNK_SIZE));
        accumBuffer = accumBuffer.subarray(CHUNK_SIZE);
        if (!cancelled) onChunk?.(chunk);
      }
    }

    if (msg.isFinal) {
      isFinalReceived = true;
      if (accumBuffer.length > 0 && !cancelled) {
        const padded = Buffer.alloc(CHUNK_SIZE, 0x7f);
        accumBuffer.copy(padded, 0);
        onChunk?.(padded);
        accumBuffer = Buffer.alloc(0);
      }
      if (!cancelled) onDone?.();
      ws.close();
    }
  });

  ws.on('error', (err) => { if (!cancelled) onError?.(err); });

  ws.on('close', () => {
    if (!isFinalReceived && accumBuffer.length > 0 && !cancelled) { onChunk?.(accumBuffer); onDone?.(); }
  });

  return () => { cancelled = true; try { ws.close(); } catch {} };
}

/**
 * generateGreeting — generates greeting audio as a single Buffer (μ-law 8kHz).
 * Used to pre-generate the greeting on startup and stream it immediately on WS connect.
 */
async function generateGreeting(text, voiceId) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voice  = voiceId || process.env.ELEVENLABS_VOICE_ID || 'hpp4J3VqNfWAUOO0d1Us';

  return new Promise((resolve, reject) => {
    const wsUrl =
      `wss://api.elevenlabs.io/v1/text-to-speech/${voice}/stream-input` +
      `?model_id=eleven_flash_v2_5&output_format=ulaw_8000&optimize_streaming_latency=4`;

    const ws = new WebSocket(wsUrl, { headers: { 'xi-api-key': apiKey } });
    const chunks = [];
    let finished = false;

    ws.on('open', () => {
      ws.send(JSON.stringify({ text: ' ', voice_settings: DEFAULT_VOICE_SETTINGS, generation_config: DEFAULT_GEN_CONFIG }));
      ws.send(JSON.stringify({ text, flush: true }));
      ws.send(JSON.stringify({ text: '' }));
    });

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (msg.error) {
        if (!finished) { finished = true; reject(new Error(`ElevenLabs: ${JSON.stringify(msg.error)}`)); }
        ws.close(); return;
      }
      if (msg.audio) chunks.push(Buffer.from(msg.audio, 'base64'));
      if (msg.isFinal) { finished = true; ws.close(); resolve(Buffer.concat(chunks)); }
    });

    ws.on('error',  (err) => { if (!finished) { finished = true; reject(err); } });
    ws.on('close',  () => {
      if (!finished) {
        finished = true;
        if (chunks.length > 0) resolve(Buffer.concat(chunks));
        else reject(new Error('ElevenLabs WS closed without audio'));
      }
    });
  });
}

module.exports = { ElevenLabsSession, streamTTS, generateGreeting };
