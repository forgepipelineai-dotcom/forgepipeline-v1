'use strict';

require('dotenv').config();

const express = require('express');
const { WebSocketServer } = require('ws');
const http = require('http');

const { DeepgramClient } = require('./lib/deepgram-client');
const { streamReply } = require('./lib/openai-client');
const { streamTTS } = require('./lib/elevenlabs-client');
const { buildSystemPrompt } = require('./lib/prompt');
const { Session } = require('./lib/session');

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// ── Health check ─────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ ok: true, service: 'forgepipeline-media-stream', ts: new Date().toISOString() });
});

// ── TwiML: start the media stream ─────────────────────────────────────────────
// This endpoint replaces the old PHP demo line's inbound webhook.
// Twilio calls this URL for the demo line 470-934-3444.
app.post('/twiml', (req, res) => {
  const wsUrl = process.env.WS_URL || `wss://${req.headers.host}/stream`;
  const greeting = `Hi, this is Tara, an AI employee for Forge Pipeline. Just so you know, you're speaking with an artificial intelligence. I'm fully trained to help. How can I help you today?`;

  // We use <Say> then <Stream> bidirectionally.
  // The stream handler sends audio back as media messages.
  res.set('Content-Type', 'text/xml');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Joanna-Neural">${greeting}</Say>
  <Connect>
    <Stream url="${wsUrl}">
      <Parameter name="greeting" value="${encodeURIComponent(greeting)}"/>
    </Stream>
  </Connect>
</Response>`);
});

// ── WebSocket server ──────────────────────────────────────────────────────────
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/stream' });

wss.on('connection', (ws) => {
  let session = null;
  let dg = null;
  let streamSid = null;
  // Track whether Tara is currently speaking (so we can detect barge-in)
  let isSpeaking = false;
  // Buffer transcribed text until speech_final
  let partialTranscript = '';
  // Throttle concurrent LLM/TTS requests
  let processingTurn = false;

  // ── Send audio back to Twilio ────────────────────────────────────────────
  function sendAudio(mulawBuffer) {
    if (ws.readyState !== ws.OPEN || !streamSid) return;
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

  // ── Handle a final caller utterance ─────────────────────────────────────
  async function handleUtterance(text) {
    if (!text || processingTurn) return;
    processingTurn = true;
    isSpeaking = false;

    console.log(`[${session?.callSid}] Caller: "${text}"`);
    session.addUserTurn(text);
    session.state = 'thinking';

    const systemPrompt = buildSystemPrompt({
      orgName: session.orgName,
      agentName: session.agentName,
    });

    let replyText = '';
    let ttsStarted = false;
    // Collect LLM tokens; start TTS after first sentence boundary
    let tokenBuffer = '';

    function flushTokenBuffer(force = false) {
      if (!tokenBuffer) return;
      // Send TTS when we hit a natural sentence boundary or force flush
      const shouldFlush = force ||
        /[.!?]\s*$/.test(tokenBuffer) ||
        tokenBuffer.length > 120;
      if (!shouldFlush) return;

      const chunk = tokenBuffer.trim();
      tokenBuffer = '';
      if (!chunk) return;

      isSpeaking = true;
      session.state = 'speaking';

      session._cancelTTS = streamTTS({
        text: chunk,
        onChunk: (audioChunk) => {
          if (session.isActive()) sendAudio(audioChunk);
        },
        onDone: () => {
          sendMark('tts-done');
        },
        onError: (err) => {
          console.error(`[${session?.callSid}] TTS error:`, err.message);
        },
      });
    }

    session._cancelLLM = await streamReply({
      history: session.history,
      systemPrompt,
      onChunk: (delta) => {
        replyText += delta;
        tokenBuffer += delta;
        flushTokenBuffer();
      },
      onDone: (full) => {
        flushTokenBuffer(true); // flush any remaining
        session.addAssistantTurn(full);
        console.log(`[${session?.callSid}] Tara: "${full}"`);
        session.state = 'listening';
        processingTurn = false;
      },
      onError: (err) => {
        console.error(`[${session?.callSid}] LLM error:`, err.message);
        // Fallback reply
        const fallback = "I didn't catch that — could you say it again?";
        session._cancelTTS = streamTTS({
          text: fallback,
          onChunk: sendAudio,
          onDone: () => {},
          onError: () => {},
        });
        session.addAssistantTurn(fallback);
        session.state = 'listening';
        processingTurn = false;
      },
    });
  }

  // ── WebSocket message handler ────────────────────────────────────────────
  ws.on('message', async (data) => {
    let msg;
    try { msg = JSON.parse(data); } catch { return; }

    switch (msg.event) {
      case 'connected':
        // Twilio connected the WebSocket
        break;

      case 'start': {
        streamSid = msg.streamSid;
        const meta = msg.start?.customParameters || {};
        session = new Session({
          callSid: msg.start?.callSid || streamSid,
          from: msg.start?.from || 'unknown',
          orgName: 'ForgePipeline',
          agentName: 'Tara',
        });
        // Record the opening greeting in history
        const greeting = decodeURIComponent(meta.greeting || 'Hello from Tara.');
        session.addAssistantTurn(greeting);

        console.log(`[${session.callSid}] Stream started from ${session.from}`);

        // Start Deepgram
        dg = new DeepgramClient({
          onTranscript: ({ text, isFinal, speechFinal, confidence }) => {
            if (!session?.isActive()) return;

            // Barge-in: if Tara is speaking and caller speaks, interrupt
            if (isSpeaking && text) {
              session.interrupt();
              isSpeaking = false;
              processingTurn = false;
              partialTranscript = '';
            }

            partialTranscript = text;

            if (speechFinal && text && text.trim().length > 1) {
              const utterance = partialTranscript.trim();
              partialTranscript = '';
              handleUtterance(utterance);
            }
          },
          onError: (err) => {
            console.error(`[${session?.callSid}] Deepgram error:`, err);
          },
          onClose: () => {
            console.log(`[${session?.callSid}] Deepgram closed`);
          },
        });
        await dg.connect();
        break;
      }

      case 'media': {
        // Raw mulaw audio from caller
        const payload = msg.media?.payload;
        if (!payload || !dg) break;
        const buf = Buffer.from(payload, 'base64');
        dg.send(buf);
        break;
      }

      case 'mark':
        // Twilio confirmed our audio was played
        if (msg.mark?.name === 'tts-done') {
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
    console.log(`[${session?.callSid || 'unknown'}] Cleanup: ${reason} (${session?.durationSeconds() || 0}s, ${session?.turns || 0} turns)`);
    if (session) {
      session.state = 'done';
      session.interrupt();
      // TODO: notify Trevor via SMS/Telegram with lead summary
    }
    if (dg) { dg.close(); dg = null; }
  }
});

// ── Start server ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
  console.log(`ForgePipeline Media Stream service running on port ${PORT}`);
  console.log(`TwiML endpoint: POST /twiml`);
  console.log(`WebSocket:      wss://<host>/stream`);
});
