// Voice usage metering — Founding 10 (500 min/mo cap, $0.25/min overage)
// Called from: /api/webhooks/post-call after every ElevenLabs ConvAI call completes
//
// Logic:
// 1. Roll over if billing period expired (lazy reset — no cron needed)
// 2. Add ceil(durationSecs / 60) to voiceMinutesUsed
// 3. If used >= 80% of cap AND alert not yet sent → Telegram to Trevor + email to org owner
// 4. If used >= 2x cap → fire second Telegram to Trevor (unusual usage spike)
// NOTE: Calls are NEVER blocked or terminated. Cap is for billing only.

import { prisma } from '@/lib/db/client';
import { Resend } from 'resend';

const TG_BOT      = process.env.TG_BOT_TOKEN   ?? '8473817355:AAElFCElCy9DoAwj5xHQuiitEh2VQzPb6yg';
const TG_CHAT     = process.env.TG_CHAT_ID     ?? '5995590724';
const RESEND_KEY  = process.env.RESEND_API_KEY ?? '';
const EMAIL_FROM  = process.env.EMAIL_FROM     ?? 'alerts@forgepipelineai.com';
const EMAIL_REPLY = process.env.EMAIL_REPLY_TO ?? 'support@forgepipelineai.com';
const CAP_DEFAULT = 500; // minutes/month
const PERIOD_DAYS = 30;

const resend = RESEND_KEY ? new Resend(RESEND_KEY) : null;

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

async function sendOwnerEmail(
  to: string,
  orgName: string,
  used: number,
  cap: number,
) {
  if (!resend) {
    console.warn('[metering] RESEND_API_KEY not set — owner email skipped');
    return;
  }
  const pct = Math.round((used / cap) * 100);
  const overage = Math.max(0, used - cap);
  try {
    await resend.emails.send({
      from: EMAIL_FROM,
      to,
      replyTo: EMAIL_REPLY,
      subject: `⚠️ You've used ${pct}% of your voice minutes — ${orgName}`,
      text: [
        `Hi,`,
        ``,
        `Your ForgePipeline AI voice assistant has used ${used} of your ${cap} included minutes this billing period (${pct}%).`,
        overage > 0
          ? `You're currently ${overage} minutes over your cap. Overage is billed at $0.25/min ($${(overage * 0.25).toFixed(2)} so far).`
          : `You haven't hit your cap yet — calls continue normally.`,
        ``,
        `Your AI receptionist will keep answering every call. This is just a heads-up so you can plan.`,
        ``,
        `Questions? Reply to this email or call your ForgePipeline account manager.`,
        ``,
        `— ForgePipeline AI`,
      ].join('\n'),
    });
    console.log(`[metering] owner email sent to ${to} for org ${orgName}`);
  } catch (e) {
    console.error('[metering] owner email failed:', e);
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
      users: {                          // ← NEW: fetch owner email
        where: { role: 'OWNER' },
        select: { email: true },
        take: 1,
      },
    },
  });
  if (!org) return;

  const cap      = org.voiceMinuteCap ?? CAP_DEFAULT;
  const ownerEmail = org.users[0]?.email ?? null;
  const now      = new Date();

  // ── 1. Lazy period rollover ──────────────────────────────────────────────
  const needsRollover =
    !org.voiceUsagePeriodStart ||
    now.getTime() - new Date(org.voiceUsagePeriodStart).getTime() > PERIOD_DAYS * 86400 * 1000;

  const prevUsed = needsRollover ? 0 : (org.voiceMinutesUsed ?? 0);
  const newUsed  = prevUsed + billableMinutes;

  // ── 2. Determine alert states ────────────────────────────────────────────
  const pct80 = Math.floor(cap * 0.80); // 400 min at default cap
  const hit80 = !needsRollover && !org.voiceAlertSent && newUsed >= pct80;
  const hit2x = newUsed >= cap * 2;     // ≥1,000 min — Trevor-only spike alert

  // ── 3. Write to DB ───────────────────────────────────────────────────────
  await prisma.organization.update({
    where: { id: orgId },
    data: {
      voiceMinutesUsed:      newUsed,
      voiceUsagePeriodStart: needsRollover ? now : org.voiceUsagePeriodStart,
      voiceAlertSent:        needsRollover ? false : (hit80 ? true : org.voiceAlertSent),
    },
  });

  // ── 4. At 80%: Telegram to Trevor + email to org owner ──────────────────
  if (hit80) {
    const overage     = Math.max(0, newUsed - cap);
    const overageCost = (overage * 0.25).toFixed(2);
    const pct         = Math.round((newUsed / cap) * 100);

    // Trevor Telegram
    await sendTelegram(
      `⚠️ Voice usage alert — ${org.name}\n` +
      `${newUsed} / ${cap} min used (${pct}%)\n` +
      `Overage: ${overage > 0 ? `${overage} min · $${overageCost}` : 'none yet'}\n` +
      `Next charge: $0.25/min after ${cap} min\n` +
      `org: ${orgId}`,
    );

    // Owner email                       ← NEW
    if (ownerEmail) {
      await sendOwnerEmail(ownerEmail, org.name, newUsed, cap);
    } else {
      console.warn(`[metering] no owner email for org ${orgId} — skipped`);
    }

    console.log(`[metering] 80% alert fired for org ${orgId} (${newUsed}/${cap} min)`);
  }

  // ── 5. Trevor-only 2× alert (unusual usage spike) ───────────────────────
  if (hit2x) {
    await sendTelegram(
      `🔴 Usage spike — ${org.name}\n` +
      `${newUsed} min used (${Math.round((newUsed / cap) * 100)}% of ${cap} cap)\n` +
      `Overage: ${newUsed - cap} min · $${((newUsed - cap) * 0.25).toFixed(2)}\n` +
      `org: ${orgId} — check in with customer`,
    );
  }

  console.log(`[metering] org=${orgId} +${billableMinutes}min → ${newUsed}/${cap} total`);
}
