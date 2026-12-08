// Voice usage metering — Founding 10 (500 min/mo cap, $0.25/min overage)
// Called from: /api/webhooks/post-call after every ElevenLabs ConvAI call completes
//
// Logic:
// 1. Roll over if billing period expired (lazy reset — no cron needed)
// 2. Add ceil(durationSecs / 60) to voiceMinutesUsed
// 3. If used >= 80% of cap AND alert not yet sent → fire alert + set flag
// 4. If used >= 2x cap → fire over-the-top Telegram alert to Trevor

import { prisma } from '@/lib/db/client';

const TG_BOT   = process.env.TG_BOT_TOKEN   ?? '8473817355:AAElFCElCy9DoAwj5xHQuiitEh2VQzPb6yg';
const TG_CHAT  = process.env.TG_CHAT_ID     ?? '5995590724';
const CAP_DEFAULT = 500; // minutes/month
const PERIOD_DAYS = 30;

async function sendTelegram(text: string) {
  try {
    await fetch(`https://api.telegram.org/bot${TG_BOT}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TG_CHAT, text }),
    });
  } catch (e) {
    console.error('[metering] Telegram alert failed:', e);
  }
}

export async function meterVoiceUsage(orgId: string, durationSecs: number): Promise<void> {
  if (durationSecs < 10) return; // ignore sub-10s calls (hangups, tests)

  const billableMinutes = Math.ceil(durationSecs / 60); // round up — matches Twilio billing

  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: {
      id: true,
      name: true,
      voiceMinuteCap: true,
      voiceMinutesUsed: true,
      voiceUsagePeriodStart: true,
      voiceAlertSent: true,
    },
  });
  if (!org) return;

  const cap = org.voiceMinuteCap ?? CAP_DEFAULT;
  const now = new Date();

  // ── 1. Lazy period rollover ──────────────────────────────────────────────
  const needsRollover =
    !org.voiceUsagePeriodStart ||
    now.getTime() - new Date(org.voiceUsagePeriodStart).getTime() > PERIOD_DAYS * 86400 * 1000;

  const prevUsed = needsRollover ? 0 : (org.voiceMinutesUsed ?? 0);
  const newUsed  = prevUsed + billableMinutes;

  // ── 2. Determine alert states ────────────────────────────────────────────
  const pct80  = Math.floor(cap * 0.80); // 400 min
  const hit80  = !needsRollover && !org.voiceAlertSent && newUsed >= pct80;
  const hit2x  = newUsed >= cap * 2;    // ≥1,000 min — Trevor alert regardless

  // ── 3. Write to DB ───────────────────────────────────────────────────────
  await prisma.organization.update({
    where: { id: orgId },
    data: {
      voiceMinutesUsed:      newUsed,
      voiceUsagePeriodStart: needsRollover ? now : org.voiceUsagePeriodStart,
      voiceAlertSent:        needsRollover ? false : (hit80 ? true : org.voiceAlertSent),
    },
  });

  // ── 4. Fire 80% alert email/Telegram to customer + Trevor ───────────────
  if (hit80) {
    const overage = newUsed - cap;
    const overageCost = overage > 0 ? (overage * 0.25).toFixed(2) : '0.00';
    const msg =
      `⚠️ Voice usage alert — ${org.name}\n` +
      `${newUsed} / ${cap} minutes used this period (${Math.round((newUsed/cap)*100)}%)\n` +
      `Overage so far: ${overage > 0 ? `${overage} min · $${overageCost}` : 'none yet'}\n` +
      `Next charge: $0.25/min after ${cap} min\n` +
      `org: ${orgId}`;
    await sendTelegram(msg);
    console.log(`[metering] 80% alert fired for org ${orgId} (${newUsed}/${cap} min)`);
  }

  // ── 5. Trevor-only 2× alert (unusual usage) ─────────────────────────────
  if (hit2x) {
    await sendTelegram(
      `🔴 Usage spike — ${org.name}\n` +
      `${newUsed} min used (${Math.round((newUsed/cap)*100)}% of ${cap} cap)\n` +
      `Overage: ${newUsed - cap} min · $${((newUsed - cap) * 0.25).toFixed(2)}\n` +
      `org: ${orgId} — check in with customer`
    );
  }

  console.log(`[metering] org=${orgId} +${billableMinutes}min → ${newUsed}/${cap} total`);
}
