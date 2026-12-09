# ForgePipeline Media Stream Service

Real-time voice agent for 470-934-3444. Replaces the PHP polling approach.

## Architecture

```
Caller → Twilio (470-934-3444) → POST /twiml
                                      ↓
                               WebSocket /stream
                                      ↓
                           ┌─────────────────────┐
                           │  Caller audio (mulaw)│
                           │        ↓            │
                           │   Deepgram Nova-3   │  $0.0048/min
                           │   (real-time STT)   │
                           │        ↓            │
                           │  speech_final event  │
                           │        ↓            │
                           │  GPT-4o-mini stream │  ~$0.001/min
                           │  (Tara brain)       │
                           │        ↓ tokens     │
                           │  ElevenLabs Flash   │  ~$0.004/min
                           │  (Bella voice/Tara) │
                           │        ↓ mulaw      │
                           │  Twilio → Caller    │
                           └─────────────────────┘
```

**Total cost: ~$0.014/min** vs current ~$0.004/min (Polly)

**Latency target: 0.6–1.5s** from end of caller speech to start of Tara reply
(vs current 3-8s with PHP blocking on OpenAI)

## Deploy (Railway)

```bash
# Install Railway CLI
npm i -g @railway/cli

# Login + init
railway login
railway init

# Set env vars
railway variables set DEEPGRAM_API_KEY=...
railway variables set OPENAI_API_KEY=...
railway variables set ELEVENLABS_API_KEY=sk_f82e01656a51c167397924b84c2427fd20f71718bd52b53b
railway variables set ELEVENLABS_VOICE_ID=hpp4J3VqNfWAUOO0d1Us
railway variables set WS_URL=wss://$(railway domain)/stream

# Deploy
railway up
```

## Update Twilio

After deploy, update 470-934-3444 Voice URL to:
`POST https://<railway-url>/twiml`

## Key features

- **Barge-in support**: Tara stops speaking if caller interrupts
- **Sentence streaming**: TTS starts after first sentence boundary (< 500ms perceived latency)
- **Short responses**: GPT limited to 120 tokens per turn to keep voice snappy
- **AI disclosure**: First words reveal it's an AI (FCC compliance)
- **Email via SMS**: Never asks callers to spell email aloud

## Files

- `server.js` — Express + WebSocket server
- `lib/deepgram-client.js` — Real-time STT
- `lib/openai-client.js` — GPT-4o-mini streaming
- `lib/elevenlabs-client.js` — TTS with native mulaw output
- `lib/session.js` — Per-call state
- `lib/prompt.js` — Tara system prompt
