export const dynamic = 'force-dynamic';
// ForgePipeline AI — POST /api/el/conversation-init
// ElevenLabs "Conversation Initiation Client Data" webhook.
// Called by EL at the start of every inbound call before the first agent utterance.
//
// Returns dynamic_variables for the agent prompt:
//   {{approved_prices}}  — formatted price list from live Shopify catalog (PCS)
//                          or M1 DB for other orgs
//   {{company_name}}     — org's name
//   {{org_id}}           — org database ID (used by request_approval tool)
//
// Auth: EL_CONV_INIT_SECRET header (sent by EL agent as custom header value).
// Shopify prices fetched live from printcutstick.net/products.json — no DB lag.

import { NextRequest, NextResponse } from 'next/server';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const CONV_INIT_SECRET = process.env.EL_CONV_INIT_SECRET ?? '';

// Shopify store URL per org (keyed by org ID)
const SHOPIFY_STORES: Record<string, string> = {
  'cmwxb9hqp0000mkhcg134171p': 'https://printcutstick.net', // PrintCutStick
};

function supaHeaders() {
  return {
    'Content-Type': 'application/json',
    apikey: SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
  };
}

async function getOrgByAgent(agentId: string): Promise<{ id: string; name: string; quotePricing: boolean } | null> {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) return null;
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/organizations?elevenLabsAgentId=eq.${encodeURIComponent(agentId)}&select=id,name,quotePricing&limit=1`,
    { headers: supaHeaders() }
  ).catch(() => null);
  if (!res?.ok) return null;
  const rows = await res.json() as Array<{ id: string; name: string; quotePricing: boolean }>;
  return rows[0] ?? null;
}

// Fetch live prices from Shopify products.json — always current, no DB lag
async function getShopifyPrices(storeUrl: string): Promise<string> {
  const res = await fetch(`${storeUrl}/products.json?limit=250`, {
    next: { revalidate: 0 }, // no caching
  }).catch(() => null);
  if (!res?.ok) return '';

  const data = await res.json() as { products: Array<{
    title: string;
    handle: string;
    variants: Array<{ price: string; title: string }>;
  }> };

  const lines: string[] = [
    'PRICING (from live Shopify catalog — quote these exactly):',
    '• For any size or product NOT listed below: say "Yes, we can do that — we\'ll confirm the price in your quote within 24 hours."',
    '• NEVER say "not on our price list." Everything is available; just quote from this list or offer a quote.',
    '',
  ];

  const SKIP_HANDLES = new Set(['get-a-quote', 'contact', 'custom-quote']);

  for (const product of data.products) {
    if (SKIP_HANDLES.has(product.handle)) continue;
    const prices = product.variants
      .map(v => parseFloat(v.price))
      .filter(p => p > 0);
    if (!prices.length) continue;

    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const unique = [...new Set(prices)].sort((a, b) => a - b);

    let priceStr: string;
    if (unique.length === 1) {
      priceStr = `$${min.toFixed(0)}`;
    } else if (unique.length <= 3) {
      priceStr = unique.map(p => `$${p.toFixed(0)}`).join(' / ');
    } else {
      priceStr = `from $${min.toFixed(0)}`;
      if (max !== min) priceStr += ` (up to $${max.toFixed(0)})`;
    }

    lines.push(`- ${product.title}: ${priceStr}`);
  }

  return lines.join('\n');
}

// Fallback: M1 DB prices (for orgs without a Shopify store)
async function getM1Prices(orgId: string): Promise<string> {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) return '';
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/knowledge_items?organizationId=eq.${encodeURIComponent(orgId)}&type=eq.PRICE&active=eq.true&select=body,requiresHuman&order=createdAt.asc`,
    { headers: supaHeaders() }
  ).catch(() => null);
  if (!res?.ok) return '';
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
  // pricing_policy: either 'ACTIVE' (Tara quotes) or 'NO_QUOTE' (Tara defers to agent)
  let pricingPolicy = 'ACTIVE';

  if (agentId) {
    const org = await getOrgByAgent(agentId).catch(() => null);
    if (org) {
      orgId = org.id;
      companyName = org.name;

      // quotePricing=false means this is an insurance/tax/legal org — Tara NEVER quotes rates
      if (org.quotePricing === false) {
        pricingPolicy = 'NO_QUOTE';
        approvedPrices = ''; // empty — Tara must not quote even if she somehow sees a price
      } else {
        const shopifyUrl = SHOPIFY_STORES[org.id];
        if (shopifyUrl) {
          // Fetch live from Shopify — always current
          approvedPrices = await getShopifyPrices(shopifyUrl).catch(() => '');
        } else {
          // Fallback to M1 DB for orgs without Shopify
          approvedPrices = await getM1Prices(org.id).catch(() => '');
        }
      }
    }
  }

  return NextResponse.json({
    dynamic_variables: {
      company_name: companyName,
      approved_prices: approvedPrices,
      org_id: orgId,
      pricing_policy: pricingPolicy,
    },
  });
}
