# VOICE-ENGINE-STATUS.md — Forge Voice Employee™ / Voice Engine

Use this document whenever voice-engine continuity is lost and a fresh session needs to resume work on Forge Voice Employee™.

## Non-Negotiable Rule
Verify against the repo and the live endpoints every time.
Do **not** rely on chat memory, assumptions, or prior summaries when reporting voice-engine status.

## Read These First
1. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/VOICE-ENGINE-STATUS.md`
2. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/render.yaml`
3. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/services/media-stream/package.json`
4. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/services/media-stream/src/index.ts`
5. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/services/media-stream/src/handlers/call.ts`
6. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/services/media-stream/src/handlers/stream.ts`
7. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/services/media-stream/src/lib/llm.ts`
8. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/app/api/webhooks/twilio/route.ts`
9. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/lib/twilio/client.ts`
10. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/src/lib/ai/respond.ts`
11. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai/prisma/schema.prisma`
12. `/Users/trevoradmin/.openclaw/workspace/projects/forgepipeline/FORGE-VOICE-GUIDE.md`
13. `/Users/trevoradmin/.openclaw/workspace/TOOLS.md`
14. `/Users/trevoradmin/.openclaw/workspace/MEMORY.md`

## Required On-Load Report
After reading the files above and checking the live endpoints, report back:
1. Whether the **custom** media-stream voice engine is merged/deployed or only on a branch
2. Whether the `forgepipeline-v1` Twilio webhook is actually healthy live
3. Whether any Render media-stream service is actually serving traffic
4. Whether live voice behavior is coming from the new engine or an older legacy stack
5. Whether any Observe / Coach / Join / AI Continue implementation exists in real code
6. Whether voice-ID assignment still matches brand policy (Tara customer-facing, Trevor sales-only)

## Current Expected State (verified 2026-08-07)
- Local repo path: `/Users/trevoradmin/.openclaw/workspace/projects/forgepipelineai`
- Current checked-out branch during verification: `media-stream-service`
- `main` does **not** contain `render.yaml` or `services/media-stream/`
- The custom media-stream engine has real committed code, but it is **branch-only / not proven shipped**
- The live portal endpoint remains `https://forgepipeline-v1.vercel.app`
- The live Twilio webhook route exists at `https://forgepipeline-v1.vercel.app/api/webhooks/twilio`, but synthetic POST checks returned **500**
- Guessed Render service URL `https://forgepipeline-media-stream.onrender.com` resolves, but `/health` returns **404** with `x-render-routing: no-server`
- There is also a **separate legacy live voice stack** on `forgepipeline.online` serving TwiML/PHP endpoints; that is **not** the new Twilio Media Streams + Deepgram + Claude engine

## Executive Conclusion
### 1) Has actual custom voice-engine build work started?
**Yes — actual build work has started.**
But it is **not live** and **not merged to main**.

### Evidence
- `services/media-stream/` contains a standalone Node/TypeScript service with:
  - Twilio inbound-call TwiML handler (`POST /incoming-call`)
  - WebSocket stream handler (`/stream`)
  - Deepgram `nova-3` live transcription
  - Anthropic routing via `claude-haiku-4-5-20251001` and `claude-sonnet-5`
  - ElevenLabs TTS output back over the open Twilio Media Stream
- Branch commits:
  - `db79e05` — added the media-stream service + Render blueprint
  - `cfb5ca9` — corrected the stack to Deepgram `nova-3`, Haiku/Sonnet routing, and bidirectional WebSocket audio return
- `main` does **not** contain these files

### Bottom line
This is **past architecture-only**. Real implementation exists.
But it is still **development-stage / branch-only / unshipped**.

## Live Deployment Reality
### A) `forgepipeline-v1` Twilio webhook (missed-call text-back / inbound SMS)
#### What is live
- `GET https://forgepipeline-v1.vercel.app/api/webhooks/twilio` → **405**
- Route is matched live by Vercel (`x-matched-path: /api/webhooks/twilio`)

#### What is not healthy
- Synthetic `POST` for missed-call payload → **500**
- Synthetic `POST` for inbound SMS payload → **500**
- Synthetic `POST` with bogus `x-twilio-signature` → **500**

#### Code path in repo
- `src/app/api/webhooks/twilio/route.ts` implements:
  - missed-call detection (`no-answer`, `busy`, `failed`)
  - lead creation / `CallLog`
  - GPT-4o-mini text-back generation via `src/lib/ai/respond.ts`
  - outbound SMS via `src/lib/twilio/client.ts`
  - analytics + lead activity logging

#### Conclusion
The feature is **implemented in code** and the route is **deployed**, but it is **not production-healthy** based on live endpoint behavior.
Do **not** treat missed-call text-back in `forgepipeline-v1` as confirmed working production functionality.
Best current classification: **shipped route, broken runtime**.

### B) Legacy live voice stack on `forgepipeline.online`
#### Verified live endpoints
- `https://forgepipeline.online/voice/sales/?endpoint=inbound` → **200** TwiML
- `https://forgepipeline.online/sales_v2.php?action=inbound` → **200** TwiML
- `https://forgepipeline.online/voice/receptionist.php` → **200** TwiML

#### Verified broken / degraded endpoints
- `https://forgepipeline.online/voice/health.php` → **503** `Tunnel Unavailable`
- `https://forgepipeline.online/voice/inbound.php` → **503** `Tunnel Unavailable`
- `https://forgepipeline.online/voice/sms.php` → **503** `Tunnel Unavailable`

#### What this means
There is real live voice infrastructure, but it is **fragmented legacy PHP/TwiML infrastructure**, not the new custom media-stream engine.
It includes ring-Trevor-first fallback logic, Tara/Hannah voice prompts, recording/gather flows, and SMS follow-up behavior.

## Shipped vs In Progress

### 1) Custom Media Streams engine (Twilio Media Streams + Deepgram Nova-3 + Claude Haiku/Sonnet)
- **State:** **IN PROGRESS / NOT SHIPPED**
- **Evidence:** branch-only `render.yaml` + `services/media-stream/`; absent from `main`
- **Conclusion:** real implementation exists, but production is not running on it

### 2) Missed-call SMS text-back in `forgepipeline-v1`
- **State:** **DEPLOYED ROUTE, NOT VERIFIED WORKING / currently appears broken**
- **Evidence:** live POST checks return 500; route exists; code path is present locally
- **Conclusion:** cannot truthfully call this feature working in production today

### 3) Legacy TwiML voice flows on `forgepipeline.online`
- **State:** **PARTIALLY LIVE**
- **Evidence:** live TwiML endpoints respond from `forgepipeline.online`; several other `/voice/*.php` endpoints return 503 tunnel failures
- **Conclusion:** an older voice system exists in production, but it is not the target custom engine and appears inconsistent/degraded

### 4) Render hosting setup
- **Repo intent:** `render.yaml` requests a **Starter** web service named `forgepipeline-media-stream`
- **Network evidence:** `forgepipeline-media-stream.onrender.com` resolves, but `/health` returns `404 Not Found` with `x-render-routing: no-server`
- **Conclusion:** blueprint exists and a Render hostname exists, but there is **no evidence of an active serving instance**
- **Pro workspace status:** **not verifiable from this machine**; no authenticated Render access was available

### 5) Observe / Coach / Join / AI Continue modes
- **State:** **NOT IMPLEMENTED in the inspected custom-engine repo/code**
- **Evidence:** no matching code paths found in `forgepipelineai` for these modes
- **Nearest related artifacts found elsewhere:**
  - legacy `forge-voice` docs mention **whisper mode** / escalation concepts
  - legacy PHP voice handlers implement **live transfer to Trevor**
- **Conclusion:** some escalation concepts exist in older systems/docs, but the requested HITL mode set is not built in the current custom engine

## Voice IDs / Brand Mapping
### Verified canonical mapping still on record
From workspace docs used as current operating source of truth:
- **Tara / customer-facing:** `hpp4J3VqNfWAUOO0d1Us`
- **Trevor / sales-only:** `aPzXLUG514HhJivHPQYT`

### What the code actually does
- The new media-stream service uses a single env var: `ELEVENLABS_VOICE_ID`
- No code-level hardcoded Tara/Trevor mapping was found inside `forgepipelineai`
- Legacy live voice PHP endpoints inspected during this audit use Polly-style voices in TwiML, not these ElevenLabs IDs

### Conflict assessment
- **No technical ID collision was found in code**
- **Operational / brand-policy risk exists** because the custom engine currently accepts only one generic `ELEVENLABS_VOICE_ID`
- If that env var is loaded with Trevor’s clone in a customer-facing inbound runtime, it would violate the current brand rule that Trevor is sales-only and Tara is customer-facing
- The narration/video project using Trevor’s voice ID is **not a platform conflict by itself**; it is the **same underlying voice asset reused across contexts**
- The risk is governance, not namespace: reuse is only a problem if Trevor’s ID is mistakenly deployed into inbound/customer-facing voice service runtime

## Important Distinction: “Voice Is Live” vs “New Engine Is Live”
Do **not** collapse these into one statement.

### True
- Some ForgePipeline voice endpoints are live on `forgepipeline.online`
- The `forgepipeline-v1` Twilio webhook route is deployed
- Real custom media-stream implementation work exists on a branch

### False
- The Twilio Media Streams + Deepgram Nova-3 + Claude Haiku/Sonnet voice engine is live in production
- The `forgepipeline-v1` missed-call text-back flow can be called healthy based on current runtime behavior
- Render media-stream hosting is confirmed provisioned and serving

## Known Open Bugs / Security / Ops Issues
1. **Custom engine not merged:** `main` lacks `render.yaml` and `services/media-stream/`
2. **Render not serving:** `forgepipeline-media-stream.onrender.com` resolves but has `x-render-routing: no-server`
3. **Portal webhook unhealthy live:** `POST /api/webhooks/twilio` returns 500 under synthetic checks
4. **Fragmented production voice stack:** live TwiML endpoints exist on `forgepipeline.online`, but other voice endpoints return `503 Tunnel Unavailable`
5. **No HITL mode implementation:** Observe / Coach / Join / AI Continue not found in current engine code
6. **Single generic ElevenLabs voice env:** current custom-engine code does not enforce Tara-vs-Trevor role separation
7. **Legacy voice code hygiene risk:** older local PHP voice files contain hardcoded third-party credentials/secrets and should be treated as sensitive cleanup targets

## Next Milestone Criteria
Do **not** call the voice engine live/stable until all of the following are true:
1. `services/media-stream/` is merged into the intended production branch/repo state
2. A real Render service (or equivalent host) returns healthy `200` from `/health`
3. Twilio inbound call webhook is pointed at the custom engine’s `/incoming-call`
4. A real Twilio test call successfully completes:
   - call answered
   - stream opens
   - caller speech transcribed by Deepgram nova-3
   - Haiku responds
   - Sonnet escalation path works for emergency/off-script cases
   - ElevenLabs audio returns over the live stream
5. `forgepipeline-v1` Twilio webhook no longer returns 500 and missed-call text-back is verified end-to-end from a real missed call
6. Voice-role governance is explicit in config:
   - Tara for customer-facing inbound interactions
   - Trevor only where sales/founder voice is intended
7. Legacy `forgepipeline.online` voice endpoints are either retired, documented, or clearly separated from the new engine
8. Any future HITL modes are implemented and named explicitly in code/docs rather than implied in sales copy

## First Action For Any Fresh Session
1. Re-check `https://forgepipeline-v1.vercel.app/api/webhooks/twilio` with safe synthetic GET/POSTs.
2. Re-check `https://forgepipeline-media-stream.onrender.com/health`.
3. Confirm whether `main` now contains `render.yaml` and `services/media-stream/`.
4. Re-check which `forgepipeline.online/voice/*` endpoints still respond 200 vs 503.
5. Verify which ElevenLabs voice ID is intended for the deployed inbound runtime before making any customer-facing claims.
