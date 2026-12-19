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

import { NextRequest, NextResponse } from 'next/server';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const CONV_INIT_SECRET = process.env.EL_CONV_INIT_SECRET ?? '';

function supaHeaders() {
  return {
    'Content-Type': 'application/json',
    apikey: SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
  };
}

async function getOrgByAgent(agentId: string): Promise<{ id: string; name: string } | null> {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) return null;
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/organizations?elevenLabsAgentId=eq.${encodeURIComponent(agentId)}&select=id,name&limit=1`,
    { headers: supaHeaders() }
  );
  if (!res.ok) return null;
  const rows = await res.json() as Array<{ id: string; name: string }>;
  return rows[0] ?? null;
}

async function getApprovedPrices(orgId: string): Promise<string> {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) return '';
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/knowledge_items?organizationId=eq.${encodeURIComponent(orgId)}&type=eq.PRICE&active=eq.true&select=body,requiresHuman&order=createdAt.asc`,
    { headers: supaHeaders() }
  );
  if (!res.ok) return '';
  const items = await res.json() as Array<{ body: string; requiresHuman: boolean }>;
  if (!items.length) return '';
  return items
    .map(i => `- ${i.requiresHuman ? '[HUMAN REQUIRED — do not quote] ' : ''}${i.body.trim()}`)
    .join('\n');
}

export async function POST(request: NextRequest) {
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
  let orgId = '';

  if (agentId) {
    const org = await getOrgByAgent(agentId).catch(() => null);
    if (org) {
      orgId = org.id;
      companyName = org.name;
      approvedPrices = await getApprovedPrices(org.id).catch(() => '');
    }
  }

  return NextResponse.json({
    dynamic_variables: {
      company_name: companyName,
      approved_prices: approvedPrices,
      org_id: orgId,
    },
  });
}
