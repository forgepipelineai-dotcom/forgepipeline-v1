/**
 * ForgePipeline AI — Day 3 Onboarding Check-in Email
 *
 * Subject: "Quick check-in — how's Tara doing?"
 *
 * Usage (Resend):
 *   import { onboardingDay3Html } from '@/emails/onboarding-day3';
 *   await resend.emails.send({
 *     from: 'Trevor <trevor@forgepipelineai.com>',
 *     to: agentEmail,
 *     subject: "Quick check-in — how's Tara doing?",
 *     html: onboardingDay3Html({ name: agentName }),
 *   });
 *
 * NOTE: Wire to Resend + a cron job after Dec 23 security gate.
 * See LAUNCH.md for the cron entry.
 */

export const SUBJECT_DAY3 = "Quick check-in — how's Tara doing?";

export function onboardingDay3Html({ name }: { name: string }): string {
  const portalUrl = 'https://app.forgepipelineai.com/dashboard';
  const feedbackEmail = 'trevor@forgepipelineai.com';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${SUBJECT_DAY3}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:'Inter',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;max-width:600px;width:100%;">

          <!-- Header -->
          <tr>
            <td style="background:#0B0D10;padding:28px 36px;text-align:center;">
              <span style="font-size:22px;font-weight:900;color:#F9FAFB;">Forge<span style="color:#B87333;">Pipeline</span> AI</span>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:36px 36px 28px;">
              <p style="margin:0 0 16px;font-size:16px;color:#111827;">Hi ${name},</p>
              <p style="margin:0 0 20px;font-size:15px;color:#374151;line-height:1.65;">
                It's been 3 days since you set up ForgePipeline. We want to make sure everything is working — and more importantly, that it's actually useful for you.
              </p>
              <p style="margin:0 0 20px;font-size:15px;color:#374151;">
                Three quick questions (reply to this email or hit the Feedback button in the portal):
              </p>

              <!-- Questions -->
              <table cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:24px;">
                <tr>
                  <td style="padding:14px 20px;background:#F9FAFB;border-left:3px solid #B87333;border-radius:0 8px 8px 0;margin-bottom:12px;display:block;">
                    <p style="margin:0;font-size:14px;font-weight:600;color:#111827;">1. What's confusing so far?</p>
                  </td>
                </tr>
                <tr><td style="height:10px;"></td></tr>
                <tr>
                  <td style="padding:14px 20px;background:#F9FAFB;border-left:3px solid #B87333;border-radius:0 8px 8px 0;">
                    <p style="margin:0;font-size:14px;font-weight:600;color:#111827;">2. What's missing that you expected?</p>
                  </td>
                </tr>
                <tr><td style="height:10px;"></td></tr>
                <tr>
                  <td style="padding:14px 20px;background:#F9FAFB;border-left:3px solid #B87333;border-radius:0 8px 8px 0;">
                    <p style="margin:0;font-size:14px;font-weight:600;color:#111827;">3. Would you pay $197/month for this?</p>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 28px;font-size:14px;color:#6B7280;line-height:1.6;">
                Reply to this email or hit the Feedback button in the
                <a href="${portalUrl}" style="color:#B87333;font-weight:600;">portal</a>.
                Every piece of feedback shapes what we build next.
              </p>

              <!-- CTA -->
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <a href="${portalUrl}" style="display:inline-block;background:#B87333;color:#0B0D10;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:10px;">
                      Open Dashboard →
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Signature -->
          <tr>
            <td style="padding:0 36px 36px;">
              <p style="margin:28px 0 4px;font-size:14px;color:#374151;">— Trevor</p>
              <p style="margin:0;font-size:13px;color:#6B7280;">ForgePipeline AI</p>
              <p style="margin:4px 0 0;font-size:12px;color:#9CA3AF;">
                <a href="mailto:${feedbackEmail}" style="color:#B87333;">${feedbackEmail}</a>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#F9FAFB;padding:20px 36px;border-top:1px solid #E5E7EB;">
              <p style="margin:0;font-size:11px;color:#9CA3AF;text-align:center;">
                ForgePipeline AI · You're receiving this because you signed up for the founding agent program.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
