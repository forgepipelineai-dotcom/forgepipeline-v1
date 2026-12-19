// ForgePipeline AI — POST /api/el/conversation-init
// ElevenLabs "Conversation Initiation Client Data" webhook.
// Called by EL at the start of every inbound call before the first agent utterance.
//
// Returns dynamic_variables for the agent prompt:
//   {{approved_prices}}  — formatted price list from M1 (org's active PRICE knowledge items)
//   {{company_name}}     — org's name
//
// If the org has no approved prices → approved_prices = "" → agent quotes nothing.
// Auth: EL_CONV_INIT_SECRET header (sent by EL agent as custom header value).
// Uses Prisma (not Supabase REST) to bypass PostgREST table grant restrictions.

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';

const CONV_INIT_SECRET = process.env.EL_CONV_INIT_SECRET ?? '';

export async function POST(request: NextRequest) {
  // Token validation
  if (CONV_INIT_SECRET) {
    const authHeader = request.headers.get('x-el-secret') ?? request.headers.get('authorization') ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;
    if (token !== CONV_INIT_SECRET) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  let body: { agent_id?: string; conversation_id?: string; called_number?: string; caller_id?: string };
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const agentId = body.agent_id ?? '';
  let companyName = 'our company';
  let approvedPrices = '';
  let orgError: string | null = null;

  if (agentId) {
    // Look up org by EL agent ID via Prisma (bypasses PostgREST permissions)
    const org = await prisma.organization.findFirst({
      where: { elevenLabsAgentId: agentId },
      select: { id: true, name: true },
    }).catch((e: Error) => { orgError = String(e.message ?? e).slice(0, 100); return null; });

    if (org) {
      companyName = org.name;

      // Fetch active M1 PRICE knowledge items for this org
      const items = await prisma.knowledgeItem.findMany({
        where: {
          organizationId: org.id,
          type: 'PRICE',
          active: true,
        },
        orderBy: { createdAt: 'asc' },
        select: { body: true, requiresHuman: true },
      }).catch(() => []);

      if (items.length > 0) {
        approvedPrices = items
          .map(item => `- ${item.requiresHuman ? '[HUMAN REQUIRED — do not quote] ' : ''}${item.body.trim()}`)
          .join('\n');
      }
    }
  }

  return NextResponse.json({
    dynamic_variables: {
      company_name: companyName,
      approved_prices: approvedPrices,
    },
    _d: { agentId, orgFound: companyName !== 'our company', prices: approvedPrices.split('\n').filter(Boolean).length, err: orgError },
  });
}
