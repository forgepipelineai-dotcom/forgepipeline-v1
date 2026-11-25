# ForgePipeline AI — Route Contents Bundle (v2, 2026-08-05)

## Status update

### Section 6 item 5 — onboarding backend transaction
**Implemented now** at:
- `src/app/api/onboarding/complete/route.ts`
- `src/app/onboarding/page.tsx`
- `src/app/onboarding/OnboardingPageClient.tsx`

Behavior:
- requires authenticated Supabase user
- reads signup metadata (`firstName`, `lastName`, `company`)
- collects remaining required org data from onboarding form (`industry`, plus optional phone/website/city/state/timezone)
- runs a Prisma transaction creating:
  - `Organization`
  - `User` with `supabaseId = auth user id`
- idempotent on retry/double-click by checking existing `User` by `supabaseId` first
- redirects provisioned users away from onboarding to `/dashboard`

### Section 6 item 6 — auth callback route
**Implemented now** at:
- `src/app/auth/callback/route.ts`

Behavior:
- handles Supabase `code` exchange via `exchangeCodeForSession(code)`
- works for email verification links and OAuth redirects
- redirects to `/dashboard` if Prisma user already exists
- redirects to `/onboarding` if session exists but provisioning has not happened yet
- `RegisterPageClient.tsx` now points email confirmation to:
  - `/auth/callback?next=/onboarding`

### Middleware change
- `src/middleware.ts` now protects both:
  - `/dashboard/:path*`
  - `/onboarding`

---

## Requested existing route contents

### `src/app/api/leads/route.ts`

```ts
// ForgePipeline AI - Leads API
// CRUD for leads + AI scoring + GHL sync

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { scoreLeadQuality } from '@/lib/ai/respond';
import { createServerComponentClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { z } from 'zod';

const createLeadSchema = z.object({
  name: z.string().optional(),
  phone: z.string().min(10),
  email: z.string().email().optional(),
  source: z.enum(['MISSED_CALL', 'INBOUND_SMS', 'WEB_FORM', 'MANUAL', 'IMPORT']).default('MANUAL'),
  jobType: z.string().optional(),
  jobDescription: z.string().optional(),
  estimatedValue: z.number().optional(),
  notes: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

const updateLeadSchema = z.object({
  status: z.string().optional(),
  stage: z.string().optional(),
  priority: z.string().optional(),
  name: z.string().optional(),
  email: z.string().email().optional(),
  jobType: z.string().optional(),
  jobDescription: z.string().optional(),
  estimatedValue: z.number().optional(),
  notes: z.string().optional(),
  assignedTo: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

// GET /api/leads - list leads for org
export async function GET(req: NextRequest) {
  const supabase = createServerComponentClient({ cookies });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const dbUser = await prisma.user.findUnique({
    where: { supabaseId: user.id },
    include: { organization: true },
  });
  if (!dbUser) return NextResponse.json({ error: 'User not found' }, { status: 404 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status');
  const stage = searchParams.get('stage');
  const source = searchParams.get('source');
  const page = parseInt(searchParams.get('page') || '1');
  const limit = parseInt(searchParams.get('limit') || '25');
  const search = searchParams.get('search');
  const sortBy = searchParams.get('sortBy') || 'createdAt';
  const sortOrder = (searchParams.get('sortOrder') || 'desc') as 'asc' | 'desc';

  const where: any = { organizationId: dbUser.organizationId };
  if (status) where.status = status;
  if (stage) where.stage = stage;
  if (source) where.source = source;
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { phone: { contains: search } },
      { email: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [leads, total] = await Promise.all([
    prisma.lead.findMany({
      where,
      include: {
        messages: { orderBy: { sentAt: 'desc' }, take: 1 },
        calls: { orderBy: { occurredAt: 'desc' }, take: 1 },
        _count: { select: { messages: true, calls: true } },
      },
      orderBy: { [sortBy]: sortOrder },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.lead.count({ where }),
  ]);

  return NextResponse.json({
    leads,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  });
}

// POST /api/leads - create lead
export async function POST(req: NextRequest) {
  const supabase = createServerComponentClient({ cookies });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const dbUser = await prisma.user.findUnique({
    where: { supabaseId: user.id },
    include: { organization: true },
  });
  if (!dbUser) return NextResponse.json({ error: 'User not found' }, { status: 404 });

  const body = await req.json();
  const parsed = createLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.errors }, { status: 400 });
  }

  const lead = await prisma.lead.create({
    data: {
      ...parsed.data,
      organizationId: dbUser.organizationId,
      status: 'NEW',
      stage: 'new',
    },
  });

  // Log creation activity
  await prisma.leadActivity.create({
    data: {
      leadId: lead.id,
      type: 'note',
      description: `Lead created manually`,
    },
  });

  // Track analytics
  await prisma.analyticsEvent.create({
    data: {
      organizationId: dbUser.organizationId,
      event: 'lead.created',
      properties: { source: lead.source, leadId: lead.id },
    },
  });

  return NextResponse.json({ lead }, { status: 201 });
}
```

### `src/app/api/stripe/webhook/route.ts`

```ts
// ForgePipeline AI - Stripe Webhook Handler
// Handles subscription lifecycle events

import { NextRequest, NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe/billing';
import { prisma } from '@/lib/db/client';
import { requireEnv } from '@/lib/env';
import Stripe from 'stripe';

export async function POST(req: NextRequest) {
  const body = await req.text();
  const sig = req.headers.get('stripe-signature')!;

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, requireEnv('STRIPE_WEBHOOK_SECRET'));
  } catch (err) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      const orgId = session.metadata?.organizationId;
      if (orgId && session.subscription) {
        await prisma.organization.update({
          where: { id: orgId },
          data: {
            stripeCustomerId: session.customer as string,
            stripeSubscriptionId: session.subscription as string,
            planStatus: 'ACTIVE',
          },
        });
      }
      break;
    }

    case 'customer.subscription.updated': {
      const sub = event.data.object as Stripe.Subscription;
      const org = await prisma.organization.findFirst({
        where: { stripeSubscriptionId: sub.id },
      });
      if (org) {
        const planId = sub.items.data[0]?.price?.id;
        const planMap: Record<string, any> = {
          [process.env.STRIPE_STARTER_PRICE_ID || '']: 'STARTER',
          [process.env.STRIPE_PRO_PRICE_ID || '']: 'PRO',
          [process.env.STRIPE_AGENCY_PRICE_ID || '']: 'AGENCY',
        };
        await prisma.organization.update({
          where: { id: org.id },
          data: {
            plan: planMap[planId] || org.plan,
            planStatus: sub.status === 'active' ? 'ACTIVE' : sub.status === 'past_due' ? 'PAST_DUE' : 'ACTIVE',
          },
        });
      }
      break;
    }

    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription;
      await prisma.organization.updateMany({
        where: { stripeSubscriptionId: sub.id },
        data: { planStatus: 'CANCELED' },
      });
      break;
    }

    case 'invoice.payment_failed': {
      const invoice = event.data.object as Stripe.Invoice;
      await prisma.organization.updateMany({
        where: { stripeCustomerId: invoice.customer as string },
        data: { planStatus: 'PAST_DUE' },
      });
      break;
    }
  }

  return NextResponse.json({ received: true });
}
```

### `src/app/api/webhooks/ghl/route.ts`

```ts
// ForgePipeline AI — /api/webhooks/ghl
// Receives inbound GoHighLevel webhook events and maps them to CRM workflow actions.
//
// Security:
//   - POST only (405 on all other methods)
//   - HMAC-SHA256 signature verification via x-ghl-signature header
//   - Idempotency key prevents duplicate processing
//   - No secrets logged
//   - Malformed payload returns 400
//
// Retry-safe: GHL retries on non-2xx. Duplicate events are detected and return 200
// immediately without re-processing, so retries are safe.

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

type GHLEventType =
  | 'ContactCreate'
  | 'ContactUpdate'
  | 'ContactDelete'
  | 'OpportunityCreate'
  | 'OpportunityStatusUpdate'
  | 'AppointmentCreate'
  | 'AppointmentUpdate'
  | 'FormSubmit'
  | 'InboundMessage'
  | 'OutboundMessage'
  | 'NoteCreate'
  | 'TaskComplete';

interface GHLWebhookPayload {
  type: GHLEventType;
  locationId: string;
  id?: string;
  contactId?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  tags?: string[];
  status?: string;
  pipelineId?: string;
  pipelineStageId?: string;
  appointmentId?: string;
  startTime?: string;
  endTime?: string;
  calendarId?: string;
  formId?: string;
  formData?: Record<string, unknown>;
  messageType?: string;
  message?: string;
  dateAdded?: string;
  dateUpdated?: string;
  [key: string]: unknown;
}

function verifySignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.GHL_WEBHOOK_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'development') {
      console.warn('[GHL Webhook] GHL_WEBHOOK_SECRET not set — skipping signature check (dev only)');
      return true;
    }
    console.error('[GHL Webhook] GHL_WEBHOOK_SECRET not configured — rejecting request');
    return false;
  }
  if (!signature) {
    console.warn('[GHL Webhook] Missing x-ghl-signature header');
    return false;
  }
  const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

const l1Cache = new Map<string, number>();

function buildIdempotencyKey(payload: GHLWebhookPayload): string {
  const id = payload.id ?? payload.contactId ?? payload.appointmentId ?? payload.formId ?? 'unknown';
  return `${payload.locationId}:${payload.type}:${id}`;
}

function l1IsDuplicate(key: string): boolean {
  const ts = l1Cache.get(key);
  if (!ts) return false;
  return Date.now() - ts < 86_400_000;
}

function l1Mark(key: string): void {
  l1Cache.set(key, Date.now());
  if (l1Cache.size > 5_000) {
    const cutoff = Date.now() - 86_400_000;
    for (const [k, t] of l1Cache) {
      if (t < cutoff) l1Cache.delete(k);
    }
  }
}

async function l2ClaimKey(key: string, eventType: string): Promise<boolean> {
  try {
    const { prisma } = await import('@/lib/db/client');
    await prisma.webhookEvent.create({
      data: {
        idempotencyKey: key,
        source: 'ghl',
        eventType,
        expiresAt: new Date(Date.now() + 7 * 86_400_000),
      },
    });
    return true;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Unique constraint') || msg.includes('P2002')) {
      return false;
    }
    if (process.env.NODE_ENV === 'development') {
      console.warn('[GHL Webhook] DB unavailable for idempotency check — L1 only (dev mode)');
      return true;
    }
    throw err;
  }
}

async function resolveOrgId(locationId: string): Promise<string | null> {
  try {
    const { prisma } = await import('@/lib/db/client');
    const integration = await prisma.integration.findFirst({
      where: { provider: 'GOHIGHLEVEL', isActive: true },
      select: { organizationId: true, config: true },
    });
    const matched = integration && (integration.config as Record<string, unknown> | null)?.locationId === locationId;
    return matched ? integration.organizationId : (process.env.GHL_DEFAULT_ORG_ID ?? null);
  } catch {
    return process.env.GHL_DEFAULT_ORG_ID ?? null;
  }
}

async function handleContactCreate(payload: GHLWebhookPayload): Promise<void> {
  const name = [payload.firstName, payload.lastName].filter(Boolean).join(' ') || null;
  if (!payload.phone) return;

  const orgId = await resolveOrgId(payload.locationId);
  if (!orgId) {
    console.warn('[GHL] ContactCreate — no orgId for locationId:', payload.locationId);
    return;
  }

  const { prisma } = await import('@/lib/db/client');
  const existing = await prisma.lead.findFirst({ where: { phone: payload.phone, organizationId: orgId } });
  if (!existing) {
    await prisma.lead.create({
      data: {
        phone: payload.phone,
        name,
        email: payload.email ?? null,
        source: 'MANUAL',
        status: 'NEW',
        organizationId: orgId,
        aiResponded: false,
      },
    }).catch(e => console.error('[GHL] ContactCreate DB failed:', e?.message));
  } else {
    await prisma.lead.update({
      where: { id: existing.id },
      data: { name: name ?? undefined, email: payload.email ?? undefined },
    }).catch(e => console.error('[GHL] ContactCreate update failed:', e?.message));
  }
}

async function handleContactUpdate(payload: GHLWebhookPayload): Promise<void> {
  if (!payload.phone) return;
  const orgId = await resolveOrgId(payload.locationId);
  if (!orgId) return;
  const { prisma } = await import('@/lib/db/client');
  const name = [payload.firstName, payload.lastName].filter(Boolean).join(' ') || undefined;
  await prisma.lead.updateMany({
    where: { phone: payload.phone, organizationId: orgId },
    data: { name, email: payload.email ?? undefined },
  }).catch(e => console.error('[GHL] ContactUpdate failed:', e?.message));
}

async function handleOpportunityStatusUpdate(payload: GHLWebhookPayload): Promise<void> {
  const statusMap: Record<string, 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'CLOSED_WON' | 'CLOSED_LOST'> = {
    open: 'NEW',
    contacted: 'CONTACTED',
    won: 'CLOSED_WON',
    lost: 'CLOSED_LOST',
    abandoned: 'CLOSED_LOST',
    qualified: 'QUALIFIED',
  };
  const newStatus = statusMap[payload.status?.toLowerCase() ?? ''] ?? 'NEW';
  if (payload.contactId) {
    const { prisma } = await import('@/lib/db/client');
    await prisma.lead.updateMany({
      where: { id: payload.contactId },
      data: { status: newStatus },
    }).catch(e => console.error('[GHL] OpportunityStatus update failed:', e?.message));
  }
}

async function handleAppointmentCreate(payload: GHLWebhookPayload): Promise<void> {
  console.log(`[GHL] AppointmentCreate — calendar:${payload.calendarId} start:${payload.startTime}`);
}

async function handleFormSubmit(payload: GHLWebhookPayload): Promise<void> {
  const formData = payload.formData as Record<string, string> | undefined;
  const phone = formData?.phone ?? formData?.Phone ?? null;
  const name = formData?.name ?? formData?.Name ?? formData?.full_name ?? null;
  const email = formData?.email ?? formData?.Email ?? null;
  if (!phone) return;

  const orgId = await resolveOrgId(payload.locationId);
  if (!orgId) return;

  const { prisma } = await import('@/lib/db/client');
  const existing = await prisma.lead.findFirst({ where: { phone, organizationId: orgId } });
  if (!existing) {
    await prisma.lead.create({
      data: {
        phone,
        name: name ?? null,
        email: email ?? null,
        source: 'WEB_FORM',
        status: 'NEW',
        organizationId: orgId,
        aiResponded: false,
      },
    }).catch(e => console.error('[GHL] FormSubmit create failed:', e?.message));
  }
}

async function handleInboundMessage(payload: GHLWebhookPayload): Promise<void> {
  console.log(`[GHL] InboundMessage — contact:${payload.contactId} type:${payload.messageType}`);
}

export async function GET() { return NextResponse.json({ error: 'Method not allowed' }, { status: 405 }); }
export async function PUT() { return NextResponse.json({ error: 'Method not allowed' }, { status: 405 }); }
export async function DELETE() { return NextResponse.json({ error: 'Method not allowed' }, { status: 405 }); }
export async function PATCH() { return NextResponse.json({ error: 'Method not allowed' }, { status: 405 }); }

export async function POST(req: NextRequest) {
  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json({ error: 'Failed to read request body' }, { status: 400 });
  }

  const signature = req.headers.get('x-ghl-signature');
  if (!verifySignature(rawBody, signature)) {
    console.warn('[GHL Webhook] Signature verification failed — request rejected');
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let payload: GHLWebhookPayload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!payload.type || typeof payload.type !== 'string') {
    return NextResponse.json({ error: 'Missing or invalid event type' }, { status: 400 });
  }
  if (!payload.locationId || typeof payload.locationId !== 'string') {
    return NextResponse.json({ error: 'Missing locationId' }, { status: 400 });
  }

  const approvedLocationId = process.env.GHL_LOCATION_ID || process.env.GHL_DEFAULT_ORG_ID;
  if (approvedLocationId && payload.locationId !== approvedLocationId) {
    return NextResponse.json({ error: 'Forbidden — locationId not approved for this endpoint' }, { status: 403 });
  }

  const idempotencyKey = buildIdempotencyKey(payload);
  if (l1IsDuplicate(idempotencyKey)) {
    return NextResponse.json({ status: 'already_processed', layer: 'l1' }, { status: 200 });
  }

  let isFirstDelivery: boolean;
  try {
    isFirstDelivery = await l2ClaimKey(idempotencyKey, payload.type);
  } catch {
    return NextResponse.json({ error: 'Idempotency check failed' }, { status: 500 });
  }

  if (!isFirstDelivery) {
    l1Mark(idempotencyKey);
    return NextResponse.json({ status: 'already_processed', layer: 'l2' }, { status: 200 });
  }

  try {
    switch (payload.type) {
      case 'ContactCreate':
        await handleContactCreate(payload);
        break;
      case 'ContactUpdate':
        await handleContactUpdate(payload);
        break;
      case 'OpportunityCreate':
        break;
      case 'OpportunityStatusUpdate':
        await handleOpportunityStatusUpdate(payload);
        break;
      case 'AppointmentCreate':
        await handleAppointmentCreate(payload);
        break;
      case 'AppointmentUpdate':
        break;
      case 'FormSubmit':
        await handleFormSubmit(payload);
        break;
      case 'InboundMessage':
        await handleInboundMessage(payload);
        break;
      default:
        break;
    }

    l1Mark(idempotencyKey);
    return NextResponse.json({ status: 'ok', event: payload.type, processed: idempotencyKey }, { status: 200 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    const isDbConnectionError = msg.includes('connect') || msg.includes('ECONNREFUSED') || msg.includes('P1001') || msg.includes('P1002') || msg.includes("Can't reach");

    if (isDbConnectionError && process.env.NODE_ENV !== 'production') {
      l1Mark(idempotencyKey);
      return NextResponse.json({ status: 'ok', event: payload.type, processed: idempotencyKey, note: 'db_unavailable_dev' }, { status: 200 });
    }

    return NextResponse.json({ error: 'Internal processing error' }, { status: 500 });
  }
}
```

### `src/app/api/webhooks/twilio/route.ts`

```ts
// ForgePipeline AI - Twilio Webhook Handler
// Processes: missed calls → instant AI text-back
//            inbound SMS → AI conversation replies

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { generateAIResponse } from '@/lib/ai/respond';
import { sendSMS, normalizePhone, isOptOut, detectEmergency } from '@/lib/twilio/client';
import { validateTwilioSignature } from '@/lib/twilio/client';
import type { TwilioInboundMessage, TwilioMissedCall } from '@/types';

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const params = Object.fromEntries(formData.entries()) as Record<string, string>;

  if (process.env.NODE_ENV === 'production') {
    const signature = req.headers.get('x-twilio-signature') || '';
    const url = process.env.WEBHOOK_BASE_URL + '/api/webhooks/twilio';
    const isValid = validateTwilioSignature(process.env.TWILIO_AUTH_TOKEN!, signature, url, params);
    if (!isValid) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 403 });
    }
  }

  const callStatus = params.CallStatus;

  if (callStatus) {
    return handleMissedCall(params as unknown as TwilioMissedCall);
  }

  if (params.Body) {
    return handleInboundSMS(params as unknown as TwilioInboundMessage);
  }

  return NextResponse.json({ ok: true });
}

async function handleMissedCall(params: TwilioMissedCall) {
  const { CallSid, From, To, CallStatus } = params;

  if (!['no-answer', 'busy', 'failed'].includes(CallStatus)) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const org = await prisma.organization.findFirst({
    where: { phone: normalizePhone(To) },
    include: { integrations: true },
  });

  if (!org) {
    return NextResponse.json({ ok: true, warning: 'org_not_found' });
  }

  const existingCall = await prisma.callLog.findUnique({
    where: { twilioCallSid: CallSid },
  });
  if (existingCall) {
    return NextResponse.json({ ok: true, skipped: 'duplicate' });
  }

  const normalizedFrom = normalizePhone(From);
  let lead = await prisma.lead.findFirst({
    where: { organizationId: org.id, phone: normalizedFrom },
    orderBy: { createdAt: 'desc' },
  });

  if (!lead) {
    lead = await prisma.lead.create({
      data: {
        organizationId: org.id,
        phone: normalizedFrom,
        source: 'MISSED_CALL',
        status: 'NEW',
        stage: 'new',
        priority: 'MEDIUM',
      },
    });
  }

  const callLog = await prisma.callLog.create({
    data: {
      organizationId: org.id,
      leadId: lead.id,
      twilioCallSid: CallSid,
      from: normalizedFrom,
      to: normalizePhone(To),
      direction: 'inbound',
      status: 'missed',
    },
  });

  const aiConfig = {
    businessName: org.name,
    industry: (org.industry as any) || 'other',
    personaName: org.aiPersona || 'Alex',
    responseStyle: 'friendly' as const,
    includeBookingLink: false,
    customInstructions: undefined,
  };

  try {
    const aiResponse = await generateAIResponse({
      callerPhone: normalizedFrom,
      config: aiConfig,
      context: 'missed_call',
    });

    await sendSMS({ to: normalizedFrom, from: normalizePhone(To), body: aiResponse.message });

    await prisma.callLog.update({
      where: { id: callLog.id },
      data: {
        textBackSent: true,
        textBackAt: new Date(),
        textBackMsg: aiResponse.message,
      },
    });

    await prisma.message.create({
      data: {
        organizationId: org.id,
        leadId: lead.id,
        from: normalizePhone(To),
        to: normalizedFrom,
        body: aiResponse.message,
        direction: 'OUTBOUND',
        aiGenerated: true,
        aiModel: 'gpt-4o-mini',
        status: 'sent',
      },
    });

    await prisma.lead.update({
      where: { id: lead.id },
      data: {
        aiResponded: true,
        aiResponseAt: new Date(),
        status: 'CONTACTED',
      },
    });

    await prisma.leadActivity.create({
      data: {
        leadId: lead.id,
        type: 'ai_response',
        description: `AI sent missed-call text-back`,
        metadata: { message: aiResponse.message, intent: aiResponse.intent },
      },
    });

    await prisma.analyticsEvent.create({
      data: {
        organizationId: org.id,
        event: 'call.missed.textback_sent',
        properties: { leadId: lead.id, intent: aiResponse.intent },
      },
    });
  } catch (err) {
    console.error('AI text-back failed:', err);
  }

  return new NextResponse(`<?xml version="1.0" encoding="UTF-8"?><Response></Response>`, {
    headers: { 'Content-Type': 'text/xml' },
  });
}

async function handleInboundSMS(params: TwilioInboundMessage) {
  const { MessageSid, From, To, Body } = params;

  if (isOptOut(Body)) {
    return new NextResponse(`<?xml version="1.0" encoding="UTF-8"?><Response></Response>`, {
      headers: { 'Content-Type': 'text/xml' },
    });
  }

  const org = await prisma.organization.findFirst({
    where: { phone: normalizePhone(To) },
  });
  if (!org) {
    return NextResponse.json({ ok: true, warning: 'org_not_found' });
  }

  let lead = await prisma.lead.findFirst({
    where: { organizationId: org.id, phone: normalizePhone(From) },
    orderBy: { createdAt: 'desc' },
    include: {
      messages: { orderBy: { sentAt: 'desc' }, take: 10 },
    },
  });

  if (!lead) {
    lead = await prisma.lead.create({
      data: {
        organizationId: org.id,
        phone: normalizePhone(From),
        source: 'INBOUND_SMS',
        status: 'NEW',
        stage: 'new',
      },
      include: { messages: true },
    });
  }

  await prisma.message.create({
    data: {
      organizationId: org.id,
      leadId: lead.id,
      twilioSid: MessageSid,
      from: normalizePhone(From),
      to: normalizePhone(To),
      body: Body,
      direction: 'INBOUND',
      status: 'received',
    },
  });

  const history = (lead as any).messages?.map((m: any) => ({
    role: m.direction === 'OUTBOUND' ? 'assistant' as const : 'user' as const,
    content: m.body,
  })) || [];

  const isUrgent = detectEmergency(Body);

  const aiConfig = {
    businessName: org.name,
    industry: (org.industry as any) || 'other',
    personaName: org.aiPersona || 'Alex',
    responseStyle: isUrgent ? 'direct' as const : 'friendly' as const,
    includeBookingLink: false,
  };

  const aiResponse = await generateAIResponse({
    callerPhone: normalizePhone(From),
    config: aiConfig,
    context: 'inbound_sms',
    previousMessages: history,
    incomingMessage: Body,
  });

  const delaySeconds = org.responseDelay || 0;
  if (delaySeconds > 0) {
    await new Promise((r) => setTimeout(r, delaySeconds * 1000));
  }

  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>${escapeXml(aiResponse.message)}</Message>
</Response>`;

  await prisma.message.create({
    data: {
      organizationId: org.id,
      leadId: lead.id,
      from: normalizePhone(To),
      to: normalizePhone(From),
      body: aiResponse.message,
      direction: 'OUTBOUND',
      aiGenerated: true,
      aiModel: 'gpt-4o-mini',
      status: 'sent',
    },
  });

  return new NextResponse(twiml, {
    headers: { 'Content-Type': 'text/xml' },
  });
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
```

---

## New files added now

### `src/app/auth/callback/route.ts`

```ts
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { prisma } from '@/lib/db/client';

function safeRedirectPath(pathname: string | null) {
  if (!pathname || !pathname.startsWith('/') || pathname.startsWith('//')) {
    return '/dashboard';
  }

  return pathname;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const next = safeRedirectPath(requestUrl.searchParams.get('next'));

  if (!code) {
    const loginUrl = new URL('/auth/login', request.url);
    loginUrl.searchParams.set('error', 'missing_code');
    return NextResponse.redirect(loginUrl);
  }

  const supabase = createRouteHandlerClient({ cookies });
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    const loginUrl = new URL('/auth/login', request.url);
    loginUrl.searchParams.set('error', error.message);
    return NextResponse.redirect(loginUrl);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const loginUrl = new URL('/auth/login', request.url);
    loginUrl.searchParams.set('error', 'session_not_created');
    return NextResponse.redirect(loginUrl);
  }

  const dbUser = await prisma.user.findUnique({
    where: { supabaseId: user.id },
    select: { id: true },
  });

  const destination = dbUser ? next : '/onboarding';
  return NextResponse.redirect(new URL(destination, request.url));
}
```

### `src/app/api/onboarding/complete/route.ts`

```ts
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

    return NextResponse.json(result, { status: result.created ? 201 : 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to complete onboarding';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
```
