// ForgePipeline AI — POST /api/el/conversation-init
// ElevenLabs "Conversation Initiation Client Data" webhook.
// Called by EL at the start of every inbound call before the first agent utterance.
//
// Returns dynamic_variables for the agent prompt:
//   {{approved_prices}}  — formatted price list from M1 (org's active PRICE knowledge items)
//   {{company_name}}     — org's name
//
// If the org has no approved prices → approved_prices = "" → agent quotes nothing.
// Auth: EL_CONV_INIT_SECRET header or none (EL does not sign this by default;
//       we validate a known bearer token set in EL agent settings as a custom header).
//
// EL calls this BEFORE the call connects, so this must respond within ~3 seconds.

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

// Look up org by elevenLabsAgentId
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

// Fetch active M1 prices for org
async function getApprovedPrices(orgId: string): Promise<string> {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) return '';
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/knowledge_items?organizationId=eq.${encodeURIComponent(orgId)}&type=eq.PRICE&active=eq.true&select=body,requiresHuman&order=createdAt.asc`,
    { headers: supaHeaders() }
  );
  if (!res.ok) return '';
  const items = await res.json() as Array<{ body: string; requiresHuman: boolean }>;
  if (!items.length) return '';

  const lines = items.map(item => {
    const prefix = item.requiresHuman ? '[HUMAN REQUIRED — do not quote] ' : '';
    return `- ${prefix}${item.body.trim()}`;
  });

  return lines.join('\n');
}

export async function POST(request: NextRequest) {
  // Optional token validation — if secret is configured, enforce it
  if (CONV_INIT_SECRET) {
    const authHeader = request.headers.get('x-el-secret') ?? request.headers.get('authorization') ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;
    if (token !== CONV_INIT_SECRET) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  let body: {
    agent_id?: string;
    conversation_id?: string;
    called_number?: string;
    caller_id?: string;
  };

  try {
    body = await request.json();
  } catch {
    // EL might send an empty body or form data — default to empty
    body = {};
  }

  const agentId = body.agent_id ?? '';

  // Look up org and fetch prices
  let companyName = 'our company';
  let approvedPrices = '';

  let orgId: string | null = null;
  let priceQueryStatus = 'not_run';
  if (agentId) {
    const org = await getOrgByAgent(agentId).catch(() => null);
    if (org) {
      orgId = org.id;
      companyName = org.name;
      // Debug: test the price query and capture status
      try {
        const priceRes = await fetch(
          `${SUPABASE_URL}/rest/v1/knowledge_items?organizationId=eq.${encodeURIComponent(org.id)}&type=eq.PRICE&active=eq.true&select=body,requiresHuman&limit=20`,
          { headers: { 'Content-Type': 'application/json', apikey: SUPABASE_SERVICE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_KEY}` } }
        );
        priceQueryStatus = `http_${priceRes.status}`;
        if (priceRes.ok) {
          const items = await priceRes.json() as Array<{ body: string; requiresHuman: boolean }>;
          priceQueryStatus += `_count_${items.length}`;
          if (items.length > 0) {
            approvedPrices = items.map(i => `- ${i.requiresHuman ? '[HUMAN REQUIRED] ' : ''}${i.body.trim()}`).join('\n');
          }
        }
      } catch (e) {
        priceQueryStatus = `error_${String(e).slice(0,50)}`;
      }
    }
  }

  // EL conversation initiation response schema
  const response = {
    dynamic_variables: {
      company_name: companyName,
      approved_prices: approvedPrices,
    },
    _debug: {
      agentId,
      orgId,
      supaUrlSet: !!SUPABASE_URL,
      supaKeySet: !!SUPABASE_SERVICE_KEY,
      priceQueryStatus,
      priceLineCount: approvedPrices.split('\n').filter(Boolean).length,
    },
  };

  return NextResponse.json(response);
}
