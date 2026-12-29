export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/db/client';

const completeOnboardingSchema = z.object({
  industry: z.string().trim().min(1),
  phone: z.string().trim().optional().or(z.literal('')),
  website: z.string().trim().url().optional().or(z.literal('')),
  city: z.string().trim().optional().or(z.literal('')),
  state: z.string().trim().optional().or(z.literal('')),
  timezone: z.string().trim().min(1).default('America/New_York'),
});

function slugify(value: string) {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

  return base || 'organization';
}

async function createUniqueSlug(tx: Prisma.TransactionClient, companyName: string) {
  const base = slugify(companyName);

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = attempt === 0 ? base : `${base}-${attempt + 1}`;
    const existing = await tx.organization.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });

    if (!existing) {
      return candidate;
    }
  }

  return `${base}-${Date.now().toString(36)}`;
}

export async function POST(request: NextRequest) {
  const supabase = createRouteHandlerClient({ cookies });
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = completeOnboardingSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors[0]?.message ?? 'Invalid onboarding payload' }, { status: 400 });
  }

  if (!user.email) {
    return NextResponse.json({ error: 'Authenticated user is missing an email address' }, { status: 400 });
  }

  const userEmail = user.email;
  const companyName = user.user_metadata?.company?.trim() || userEmail.split('@')[0];
  const ownerName = [user.user_metadata?.firstName, user.user_metadata?.lastName]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .join(' ')
    .trim() || null;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existingUser = await tx.user.findUnique({
        where: { supabaseId: user.id },
        include: { organization: true },
      });

      if (existingUser) {
        return {
          created: false,
          user: existingUser,
          organization: existingUser.organization,
        };
      }

      const slug = await createUniqueSlug(tx, companyName);
      const organization = await tx.organization.create({
        data: {
          name: companyName,
          slug,
          industry: parsed.data.industry,
          phone: parsed.data.phone || null,
          email: userEmail,
          website: parsed.data.website || null,
          city: parsed.data.city || null,
          state: parsed.data.state || null,
          timezone: parsed.data.timezone,
        },
      });

      const createdUser = await tx.user.create({
        data: {
          supabaseId: user.id,
          email: userEmail,
          name: ownerName,
          phone: parsed.data.phone || null,
          role: 'OWNER',
          organizationId: organization.id,
        },
      });

      return {
        created: true,
        user: createdUser,
        organization,
      };
    });

    // Fire welcome email (best-effort — never block account creation)
    if (result.created) {
      void sendWelcomeEmail({
        to: userEmail,
        firstName: ownerName?.split(' ')[0] ?? 'there',
      }).catch((err) => console.error('[onboarding] welcome email failed:', err));
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to complete onboarding';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// ── Welcome email ──────────────────────────────────────────────────────────────
async function sendWelcomeEmail({ to, firstName }: { to: string; firstName: string }) {
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!RESEND_API_KEY) {
    console.warn('[onboarding] RESEND_API_KEY not set — skipping welcome email');
    return;
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.forgepipelineai.com';
  const pdfUrl = `${appUrl}/onboarding/Quick-Start-Guide.pdf`;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>Your ForgePipeline sign-up link</title>
<style>
body{margin:0;padding:0;background:#f4f4f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif}
.wrapper{max-width:600px;margin:0 auto;background:#fff}
.header-img{width:100%;display:block}
.body{padding:40px 48px}
.greeting{font-size:22px;font-weight:700;color:#0B1321;margin:0 0 16px}
p{font-size:16px;line-height:1.6;color:#374151;margin:0 0 20px}
.steps{background:#f9fafb;border-radius:8px;padding:24px 28px;margin:0 0 28px}
.steps h3{font-size:14px;font-weight:700;color:#6B7280;text-transform:uppercase;letter-spacing:.08em;margin:0 0 16px}
.step{display:flex;align-items:flex-start;margin-bottom:14px}
.step-num{background:#B87333;color:#fff;font-size:13px;font-weight:700;border-radius:50%;width:24px;height:24px;min-width:24px;text-align:center;line-height:24px;margin-right:14px;margin-top:1px}
.step-text{font-size:15px;color:#374151;line-height:1.5}
.divider{border:none;border-top:1px solid #E5E7EB;margin:28px 0}
.footer{background:#0B1321;padding:28px 48px}
.footer p{color:#9CA3AF;font-size:13px;line-height:1.6;margin:0 0 8px}
.footer a{color:#B87333;text-decoration:none}
.footer-logo{font-size:18px;font-weight:700;color:#B87333;margin:0 0 16px;display:block}
</style>
</head>
<body>
<div class="wrapper">
  <img class="header-img" src="https://forgepipelineai.com/assets/img/welcome-banner.jpg" alt="Welcome to ForgePipeline AI" />
  <div class="body">
    <p class="greeting">You&rsquo;re invited to ForgePipeline, ${firstName}.</p>
    <p>Your account is set up and ready. Here&rsquo;s how to get started:</p>
    <div class="steps">
      <h3>What you&rsquo;ll do</h3>
      <div class="step"><span class="step-num">1</span><span class="step-text">Log in and confirm your email</span></div>
      <div class="step"><span class="step-num">2</span><span class="step-text">Follow the in-app guided tour (runs automatically on first login)</span></div>
      <div class="step"><span class="step-num">3</span><span class="step-text">We&rsquo;ll schedule a quick call to turn on call forwarding together</span></div>
    </div>
    <p><strong>Your 14-day trial starts when Tara goes live on your line</strong> &mdash; not today, so there&rsquo;s no rush.</p>
    <p>Download the Quick Start guide:<br><a href="${pdfUrl}" style="color:#B87333;">&#8595; ForgePipeline Quick Start (PDF)</a></p>
    <hr class="divider">
    <p style="font-size:14px;color:#6B7280;">Questions? Tap <strong>Feedback</strong> inside the portal anytime,<br>or email us: <a href="mailto:support@forgepipelineai.com" style="color:#B87333;">support@forgepipelineai.com</a></p>
  </div>
  <div class="footer">
    <span class="footer-logo">ForgePipeline AI</span>
    <p>You&rsquo;re receiving this because Trevor Green invited you.</p>
    <p><a href="https://forgepipelineai.com/privacy">Privacy</a> &nbsp;&middot;&nbsp; <a href="https://forgepipelineai.com/sms-terms">SMS Terms</a></p>
    <p style="margin-top:16px;color:#6B7280;">300 Peachtree St NE, Ste CS2 #3601, Atlanta, GA 30308</p>
  </div>
</div>
</body>
</html>`;

  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'ForgePipeline AI <no-reply@forgepipelineai.com>',
      to: [to],
      subject: 'Your ForgePipeline sign-up link',
      html,
    }),
  });
}
