export const dynamic = 'force-dynamic';
// ForgePipeline AI - Twilio Webhook Handler
// Processes: missed calls → instant AI text-back
//            inbound SMS → AI conversation replies

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { generateAIResponse } from '@/lib/ai/respond';
import { sendSMS, normalizePhone, isOptOut, detectEmergency } from '@/lib/twilio/client';
import { validateTwilioSignature } from '@/lib/twilio/client';
import { processOwnerSms } from '@/lib/ai/knowledge';
import type { TwilioInboundMessage, TwilioMissedCall } from '@/types';

// POST /api/webhooks/twilio
// Handles both missed calls and inbound SMS
export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const params = Object.fromEntries(formData.entries()) as Record<string, string>;

  // Validate Twilio signature in production
  if (process.env.NODE_ENV === 'production') {
    const signatureError = validateProductionTwilioSignature(req, params);
    if (signatureError) {
      return signatureError;
    }
  }

  const callStatus = params.CallStatus;
  const from = params.From;
  const to = params.To;

  // ─────────────────────────────────────────────
  // MISSED CALL HANDLER
  // ─────────────────────────────────────────────
  if (callStatus) {
    try {
      return await handleMissedCall(params as unknown as TwilioMissedCall);
    } catch (error) {
      return handleWebhookProcessingError('missed_call', error);
    }
  }

  // ─────────────────────────────────────────────
  // INBOUND SMS HANDLER
  // ─────────────────────────────────────────────
  if (params.Body) {
    try {
      return await handleInboundSMS(params as unknown as TwilioInboundMessage);
    } catch (error) {
      return handleWebhookProcessingError('inbound_sms', error);
    }
  }

  return NextResponse.json({ ok: true });
}

// ─────────────────────────────────────────────
async function handleMissedCall(params: TwilioMissedCall) {
  const { CallSid, From, To, CallStatus } = params;

  // Only process missed/no-answer calls
  if (!['no-answer', 'busy', 'failed'].includes(CallStatus)) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  // Find organization by business phone
  const org = await prisma.organization.findFirst({
    where: { phone: normalizePhone(To) },
    include: { integrations: true },
  });

  if (!org) {
    console.warn('No org found for phone:', To);
    return NextResponse.json({ ok: true, warning: 'org_not_found' });
  }

  // Check if we already processed this call
  const existingCall = await prisma.callLog.findUnique({
    where: { twilioCallSid: CallSid },
  });
  if (existingCall) {
    return NextResponse.json({ ok: true, skipped: 'duplicate' });
  }

  // Find or create lead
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

  // Log the call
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

  // Generate AI text-back response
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
      organizationId: org.id,
    });

    // Send the text-back
    await sendSMS({
      to: normalizedFrom,
      from: normalizePhone(To),
      body: aiResponse.message,
    });

    // Update call log
    await prisma.callLog.update({
      where: { id: callLog.id },
      data: {
        textBackSent: true,
        textBackAt: new Date(),
        textBackMsg: aiResponse.message,
      },
    });

    // Log message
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

    // Update lead
    await prisma.lead.update({
      where: { id: lead.id },
      data: {
        aiResponded: true,
        aiResponseAt: new Date(),
        status: 'CONTACTED',
      },
    });

    // Log activity
    await prisma.leadActivity.create({
      data: {
        leadId: lead.id,
        type: 'ai_response',
        description: `AI sent missed-call text-back`,
        metadata: { message: aiResponse.message, intent: aiResponse.intent },
      },
    });

    // Track analytics
    await prisma.analyticsEvent.create({
      data: {
        organizationId: org.id,
        event: 'call.missed.textback_sent',
        properties: { leadId: lead.id, intent: aiResponse.intent },
      },
    });

  } catch (err) {
    console.error('AI text-back failed:', err);
    // Don't throw - log and continue
  }

  // Return TwiML
  return new NextResponse(
    `<?xml version="1.0" encoding="UTF-8"?><Response></Response>`,
    { headers: { 'Content-Type': 'text/xml' } }
  );
}

// ─────────────────────────────────────────────
async function handleInboundSMS(params: TwilioInboundMessage) {
  const { MessageSid, From, To, Body } = params;
  const normalizedFrom = normalizePhone(From);
  const normalizedTo = normalizePhone(To);

  // Check opt-out
  if (isOptOut(Body)) {
    return emptyTwimlResponse();
  }

  const org = await prisma.organization.findFirst({
    where: { phone: normalizedTo },
  });
  if (!org) {
    return NextResponse.json({ ok: true, warning: 'org_not_found' });
  }

  // ─────────────────────────────────────────────
  // OWNER SMS → Business-Rules Engine (§8 Update 002)
  // Check if this message is from the org owner.
  // Owner phone is stored in org.ownerPhone or falls back to
  // OWNER_PHONE_OVERRIDE env var (for Gate3 QA testing).
  // ─────────────────────────────────────────────
  const ownerPhone = org.ownerPhone || process.env.OWNER_PHONE_OVERRIDE || null;
  const isOwnerMessage = !!ownerPhone && normalizedFrom === normalizePhone(ownerPhone);

  if (isOwnerMessage) {
    return await handleOwnerSms({
      org,
      from: normalizedFrom,
      to: normalizedTo,
      body: Body,
      messageSid: MessageSid,
    });
  }

  // Find or create lead
  let lead = await prisma.lead.findFirst({
    where: { organizationId: org.id, phone: normalizedFrom },
    orderBy: { createdAt: 'desc' },
    include: {
      messages: { orderBy: { sentAt: 'desc' }, take: 10 },
    },
  });

  if (!lead) {
    lead = await prisma.lead.create({
      data: {
        organizationId: org.id,
        phone: normalizedFrom,
        source: 'INBOUND_SMS',
        status: 'NEW',
        stage: 'new',
      },
      include: { messages: true },
    });
  }

  const existingInbound = MessageSid
    ? await prisma.message.findUnique({
        where: { twilioSid: MessageSid },
      })
    : null;

  if (existingInbound) {
    const priorReply = await prisma.message.findFirst({
      where: {
        organizationId: existingInbound.organizationId,
        leadId: existingInbound.leadId,
        direction: 'OUTBOUND',
      },
      orderBy: { sentAt: 'desc' },
    });

    const duplicateReply = priorReply?.body || buildFallbackSmsReply(org.name, Body);
    return smsTwimlResponse(duplicateReply);
  }

  // Log inbound message
  await prisma.message.create({
    data: {
      organizationId: org.id,
      leadId: lead.id,
      twilioSid: MessageSid,
      from: normalizedFrom,
      to: normalizedTo,
      body: Body,
      direction: 'INBOUND',
      status: 'received',
    },
  });

  // Build conversation history
  const history = (lead as any).messages?.map((m: any) => ({
    role: m.direction === 'OUTBOUND' ? 'assistant' as const : 'user' as const,
    content: m.body,
  })) || [];

  const aiConfig = {
    businessName: org.name,
    industry: (org.industry as any) || 'other',
    personaName: org.aiPersona || 'Alex',
    responseStyle: detectEmergency(Body) ? 'direct' as const : 'friendly' as const,
    includeBookingLink: false,
  };

  let replyBody = buildFallbackSmsReply(org.name, Body);
  let aiGenerated = false;
  let aiModel: string | null = null;

  try {
    const aiResponse = await generateAIResponse({
      callerPhone: normalizedFrom,
      config: aiConfig,
      context: 'inbound_sms',
      previousMessages: history,
      incomingMessage: Body,
      organizationId: org.id,
    });

    if (aiResponse.message?.trim()) {
      replyBody = aiResponse.message.trim();
      aiGenerated = true;
      aiModel = 'gpt-4o-mini';
    }
  } catch (error) {
    console.error('Twilio inbound SMS AI fallback:', error);
  }

  // Add delay if configured (simulate human response time)
  const delaySeconds = org.responseDelay || 0;
  if (delaySeconds > 0) {
    await new Promise((r) => setTimeout(r, delaySeconds * 1000));
  }

  await prisma.message.create({
    data: {
      organizationId: org.id,
      leadId: lead.id,
      from: normalizedTo,
      to: normalizedFrom,
      body: replyBody,
      direction: 'OUTBOUND',
      aiGenerated,
      aiModel,
      status: 'sent',
    },
  });

  return smsTwimlResponse(replyBody);
}

// ─────────────────────────────────────────────
// OWNER SMS HANDLER — routes to business-rules engine
// ─────────────────────────────────────────────
async function handleOwnerSms(params: {
  org: { id: string; name: string; industry: string; phone: string | null };
  from: string;
  to: string;
  body: string;
  messageSid: string;
}): Promise<NextResponse> {
  const { org, from, to, body, messageSid } = params;

  const result = await processOwnerSms({
    organizationId: org.id,
    ownerPhone: from,
    messageBody: body,
    messageSid,
    businessName: org.name,
    industry: org.industry,
  });

  // Log the inbound owner message
  await prisma.message.create({
    data: {
      organizationId: org.id,
      twilioSid: messageSid,
      from,
      to,
      body,
      direction: 'INBOUND',
      aiGenerated: false,
      status: 'received',
    },
  }).catch(() => {}); // best-effort; don't block reply

  // If the engine has a reply, send it and log it
  if (result.replyMessage) {
    await sendSMS({ to: from, from: to, body: result.replyMessage }).catch(() => {});

    await prisma.message.create({
      data: {
        organizationId: org.id,
        from: to,
        to: from,
        body: result.replyMessage,
        direction: 'OUTBOUND',
        aiGenerated: true,
        aiModel: 'knowledge-engine',
        status: 'sent',
      },
    }).catch(() => {});
  }

  // TwiML empty response (we send via REST API above, not TwiML <Message>)
  return emptyTwimlResponse();
}

function buildFallbackSmsReply(businessName: string, incomingMessage: string): string {
  const urgent = detectEmergency(incomingMessage);
  if (urgent) {
    return `Thanks for reaching out to ${businessName}. We got your message and will contact you as quickly as possible. If this is unsafe or urgent, please call 911 or your emergency utility provider right now.`;
  }

  return `Thanks for contacting ${businessName}. We got your message and will follow up shortly to help with your estimate or next step.`;
}

function smsTwimlResponse(message: string): NextResponse {
  return new NextResponse(
    `<?xml version="1.0" encoding="UTF-8"?>\n<Response>\n  <Message>${escapeXml(message)}</Message>\n</Response>`,
    { headers: { 'Content-Type': 'text/xml' } },
  );
}

function validateProductionTwilioSignature(
  req: NextRequest,
  params: Record<string, string>
): NextResponse | null {
  const signature = req.headers.get('x-twilio-signature')?.trim() || '';
  if (!signature) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 403 });
  }

  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  if (!authToken) {
    console.error('Twilio webhook misconfigured: missing TWILIO_AUTH_TOKEN');
    return NextResponse.json({ error: 'Webhook misconfigured' }, { status: 503 });
  }

  const forwardedProto = req.headers.get('x-forwarded-proto') || 'https';
  const forwardedHost = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const requestOrigin = forwardedHost ? `${forwardedProto}://${forwardedHost}` : req.nextUrl.origin;

  const candidateUrls = [
    process.env.WEBHOOK_BASE_URL?.trim(),
    requestOrigin,
    req.nextUrl.origin,
  ]
    .filter((value): value is string => Boolean(value))
    .map((base) => `${base.replace(/\/$/, '')}/api/webhooks/twilio`);

  try {
    const isValid = candidateUrls.some((url) =>
      validateTwilioSignature(authToken, signature, url, params)
    );

    if (!isValid) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 403 });
    }
  } catch (error) {
    console.error('Twilio signature validation failed:', error);
    return NextResponse.json({ error: 'Webhook misconfigured' }, { status: 503 });
  }

  return null;
}

function handleWebhookProcessingError(
  context: 'missed_call' | 'inbound_sms',
  error: unknown,
): NextResponse {
  const message = error instanceof Error ? error.message : String(error);
  const responseLabel = context === 'missed_call' ? 'call' : 'message';

  if (isInfrastructureError(message)) {
    console.error(`Twilio webhook ${responseLabel} deferred:`, message);
    return emptyTwimlResponse();
  }

  console.error(`Twilio webhook ${responseLabel} failed:`, message);
  return NextResponse.json({ error: 'Internal processing error' }, { status: 500 });
}

function isInfrastructureError(message: string): boolean {
  return [
    'Can\'t reach database server',
    'PrismaClientInitializationError',
    'P1001',
    'P1002',
    'ECONNREFUSED',
    'Missing required environment variable',
  ].some((token) => message.includes(token));
}

function emptyTwimlResponse(): NextResponse {
  return new NextResponse(
    `<?xml version="1.0" encoding="UTF-8"?><Response></Response>`,
    { headers: { 'Content-Type': 'text/xml' } },
  );
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
