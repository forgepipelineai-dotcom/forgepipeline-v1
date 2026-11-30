'use strict';

require('dotenv').config();

const https = require('https');
const express = require('express');
const { WebSocketServer } = require('ws');
const http = require('http');

const { DeepgramClient } = require('./lib/deepgram-client');
const { streamReply } = require('./lib/openai-client');
const { streamTTS, generateGreeting } = require('./lib/elevenlabs-client');
const { buildSystemPrompt } = require('./lib/prompt');
const { Session } = require('./lib/session');

const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN   = process.env.TWILIO_AUTH_TOKEN;

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// Request logger
app.use((req, res, next) => {
  console.log(`[HTTP] ${req.method} ${req.path} host=${req.headers.host} ua=${req.headers['user-agent']?.substring(0,40)}`);
  next();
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
function buildTwiML(wsUrl, record = false, callSid = null) {
  // Note: <Connect><Stream> only supports track="inbound_track" (default).
  // "both_tracks" is ONLY valid with <Start><Stream> (error 31941 if used with <Connect>).
  // Recording is handled via Twilio Recordings REST API in startTwilioRecording().
  // No <Say> here — greeting is streamed as ElevenLabs audio on WS connect.
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <Stream url="${wsUrl}">
      <Parameter name="record" value="${record ? 'true' : 'false'}"/>
    </Stream>
  </Connect>
</Response>`;
}

// ── Production TwiML (no recording — do NOT point 470-934-3444 here without Trevor's OK) ──
app.post('/twiml', (req, res) => {
  const wsUrl = process.env.WS_URL || `wss://${req.headers.host}/stream`;
  const callSid = req.body?.CallSid;
  if (callSid) twimlCalledAt.set(callSid, Date.now());
  res.set('Content-Type', 'text/xml');
  res.send(buildTwiML(wsUrl, false, callSid));
});

// ── Test TwiML (recording ENABLED — for test number +14709703015 only) ───────
app.post('/twiml-test', (req, res) => {
  const wsUrl = process.env.WS_URL || `wss://${req.headers.host}/stream`;
  const callSid = req.body?.CallSid;
  if (callSid) twimlCalledAt.set(callSid, Date.now());
  res.set('Content-Type', 'text/xml');
  res.send(buildTwiML(wsUrl, true, callSid));
});

// ── Twilio recording callback ─────────────────────────────────────────────────
app.post('/recording-status', (req, res) => {
  const { CallSid, RecordingUrl, RecordingStatus, RecordingDuration } = req.body;
  console.log(`[RECORDING] CallSid=${CallSid} Status=${RecordingStatus} Duration=${RecordingDuration}s URL=${RecordingUrl}`);
  res.sendStatus(200);
});

// ── WebSocket server ──────────────────────────────────────────────────────────
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/stream' });

wss.on('connection', (ws) => {
  let session = null;
  let dg = null;
  let streamSid = null;
  let isSpeaking = false;
  let partialTranscript = '';
  let processingTurn = false;
  let shouldRecord = false;

  // ── Latency tracking ────────────────────────────────────────────────────────
  // Tracks timestamps for each turn. Key metric: speech_end → first_audio_to_twilio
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
    // Print a machine-parseable latency line for log extraction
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
        const r = JSON.parse(d);
        console.log(`[RECORDING] Started: SID=${r.sid} CallSid=${callSid}`);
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

    const systemPrompt = buildSystemPrompt({ orgName: session.orgName, agentName: session.agentName });

    let replyText = '';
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

      session._cancelTTS = streamTTS({
        text: chunk,
        latencyLog: (evt) => markLatency(evt),
        onChunk: (audioChunk) => {
          if (session.isActive()) sendAudio(audioChunk);
        },
        onDone: () => { sendMark('tts-done'); },
        onError: (err) => {
          console.error(`[${session?.callSid}] TTS error:`, err.message);
        },
      });
    }

    session._cancelLLM = await streamReply({
      history: session.history,
      systemPrompt,
      onChunk: (delta) => {
        if (!llmFirstToken) {
          llmFirstToken = true;
          markLatency('llm_first_token');
        }
        replyText += delta;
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
        const meta = msg.start?.customParameters || {};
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

        // ── Greeting flag: block Deepgram transcripts until greeting is done ──
        let greetingPlayed = false;
        const greetingDoneAt = wsStartAt; // updated below

        dg = new DeepgramClient({
          onTranscript: ({ text, isFinal, speechFinal, confidence }) => {
            if (!session?.isActive()) return;
            // Don't process caller speech during greeting playback
            if (!greetingPlayed) return;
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
          onError: (err) => console.error(`[${session?.callSid}] Deepgram error:`, err),
          onClose: () => console.log(`[${session?.callSid}] Deepgram closed`),
        });
        await dg.connect();

        // ── Stream pre-generated greeting immediately ──────────────────────────
        if (greetingBuffer) {
          const CHUNK_SIZE = 160;
          let offset = 0;
          const firstChunkSentAt = Date.now();
          console.log(`[TIMING] first_greeting_audio_sent=${firstChunkSentAt - wsStartAt}ms callSid=${callSid}`);
          console.log(`[TIMING] BEFORE_6s_SILENCE_FIXED twiml_to_first_audio=${twimlFetchAt ? firstChunkSentAt - twimlFetchAt : 'unknown'}ms callSid=${callSid}`);

          while (offset < greetingBuffer.length) {
            const end = Math.min(offset + CHUNK_SIZE, greetingBuffer.length);
            let chunk = greetingBuffer.subarray(offset, end);
            if (chunk.length < CHUNK_SIZE) {
              // Pad to 160 bytes with μ-law silence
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
        } else {
          // Fallback: greeting was not pre-generated — log and proceed
          // (Caller will hear silence until they speak, same as before)
          console.warn(`[GREETING] greetingBuffer null — no greeting audio streamed for ${callSid}`);
          greetingPlayed = true; // allow transcripts immediately
        }

        // Safety fallback: allow transcripts after 5s even if mark never arrives
        setTimeout(() => {
          if (!greetingPlayed) {
            greetingPlayed = true;
            console.log(`[GREETING] Fallback: enabling transcripts after 5s timeout for ${callSid}`);
          }
        }, 5000);

        // ── Listen for greeting-done mark to enable transcripts ───────────────
        const _origMarkHandler = ws.listeners('message');
        // We'll handle the mark in the existing 'mark' case below via greetingPlayed
        // Store greetingPlayed setter in a closure accessible to mark handler
        ws._greetingPlayed = () => { greetingPlayed = true; };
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
          // Unlock Deepgram transcript processing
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
    // Print final latency summary for all turns
    if (latency.turns.length > 0) {
      const totals = latency.turns.map(t => t.totalMs);
      const median = totals.slice().sort((a,b)=>a-b)[Math.floor(totals.length/2)];
      const worst = Math.max(...totals);
      console.log(`[LATENCY_SUMMARY] callSid=${session?.callSid} turns=${totals.length} median=${median}ms worst=${worst}ms all=[${totals.join(',')}]`);
    }
    console.log(`[${session?.callSid || 'unknown'}] Cleanup: ${reason} (${session?.durationSeconds() || 0}s, ${session?.turns || 0} turns)`);
    if (session) { session.state = 'done'; session.interrupt(); }
    if (dg) { dg.close(); dg = null; }
  }
});

// ── Start server ──────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
  console.log(`ForgePipeline Media Stream service running on port ${PORT}`);
  console.log(`TwiML endpoint: POST /twiml`);
  console.log(`TwiML test:     POST /twiml-test (recording enabled)`);
  console.log(`WebSocket:      wss://<host>/stream`);
  // Pre-generate greeting audio asynchronously after server starts
  preloadGreeting();
});
