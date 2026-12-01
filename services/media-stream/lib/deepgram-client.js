'use strict';

const { createClient, LiveTranscriptionEvents } = require('@deepgram/sdk');

/**
 * Creates a Deepgram real-time streaming session.
 * Returns an object with:
 *  - send(chunk)   — send a Buffer of mulaw/linear16 audio
 *  - close()       — cleanly close the session
 *
 * Deepgram Nova-3 streaming: $0.0048/min (pay-as-you-go, verified 2026-11-30)
 *
 * Fix 2026-12-01: added onUtteranceEnd callback (LiveTranscriptionEvents.UtteranceEnd)
 * for 1200ms final-fallback trigger when speechFinal never fires.
 */
class DeepgramClient {
  constructor({ apiKey, onTranscript, onUtteranceEnd, onError, onClose } = {}) {
    this._onTranscript    = onTranscript    || (() => {});
    this._onUtteranceEnd  = onUtteranceEnd  || (() => {});
    this._onError         = onError         || console.error;
    this._onClose         = onClose         || (() => {});
    this._apiKey          = apiKey          || process.env.DEEPGRAM_API_KEY;
    this._connection      = null;
    this._ready           = false;
    this._queue           = []; // buffer chunks until connection is live
  }

  async connect() {
    const dg = createClient(this._apiKey);
    this._connection = dg.listen.live({
      model: 'nova-3',
      language: 'en-US',
      encoding: 'mulaw',
      sample_rate: 8000,
      channels: 1,
      punctuate: true,
      interim_results: true,
      endpointing: 400,       // ms of silence to trigger utterance end
      utterance_end_ms: 1200, // final safety fallback: 1.2s total silence
      smart_format: true,
    });

    this._connection.on(LiveTranscriptionEvents.Open, () => {
      this._ready = true;
      // Drain queued audio
      while (this._queue.length) {
        this._connection.send(this._queue.shift());
      }
    });

    this._connection.on(LiveTranscriptionEvents.Transcript, (data) => {
      const alt = data?.channel?.alternatives?.[0];
      if (!alt) return;
      const text = alt.transcript?.trim();
      if (!text) return;
      this._onTranscript({
        text,
        isFinal:     data.is_final,
        speechFinal: data.speech_final, // true = end of utterance
        confidence:  alt.confidence,
      });
    });

    // UtteranceEnd fires when utterance_end_ms of silence is detected.
    // This is the final safety net for callers who stop mid-sentence and don't resume.
    if (this._connection.on && LiveTranscriptionEvents.UtteranceEnd) {
      this._connection.on(LiveTranscriptionEvents.UtteranceEnd, (data) => {
        this._onUtteranceEnd(data);
      });
    }

    this._connection.on(LiveTranscriptionEvents.Error, (err) => {
      this._onError(err);
    });

    this._connection.on(LiveTranscriptionEvents.Close, () => {
      this._ready = false;
      this._onClose();
    });

    return this;
  }

  send(chunk) {
    if (!this._connection) return;
    if (this._ready) {
      this._connection.send(chunk);
    } else {
      this._queue.push(chunk);
    }
  }

  /**
   * Send a keepAlive message to prevent Deepgram from closing the connection
   * during periods of inactivity (e.g. while greeting is playing).
   * Deepgram closes idle connections after ~10 seconds with no audio.
   */
  keepAlive() {
    if (this._connection && this._ready) {
      try { this._connection.keepAlive(); } catch {}
    }
  }

  close() {
    if (this._connection) {
      try { this._connection.finish(); } catch {}
      this._connection = null;
    }
    this._ready = false;
    this._queue = [];
  }
}

module.exports = { DeepgramClient };
