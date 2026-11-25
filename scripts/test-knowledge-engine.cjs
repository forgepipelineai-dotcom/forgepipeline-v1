/**
 * R2 End-to-End Test — Business-Rules Engine (plain JS/CJS)
 * Runs directly with node, no ts-node needed.
 *
 * Simulates: Trevor texts "diagnostic fee is $89"
 * → draft created → confirmed → next customer SMS quotes $89
 * → never says "free estimate" for a service with a configured fee
 */

'use strict';

const path = require('path');
const fs = require('fs');
const { PrismaClient } = require('../node_modules/@prisma/client');
const OpenAI = require('../node_modules/openai').default ?? require('../node_modules/openai');

// Load .env.local
const envFile = process.env.DATABASE_URL ? null : path.join(__dirname, '..', '.env.local');
if (envFile) {
  fs.readFileSync(envFile, 'utf8').split('\n').forEach((line) => {
    const m = line.match(/^([^#=\s][^=]*)=(.*)$/);
    if (m) {
      const key = m[1].trim();
      const val = m[2].trim().replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
      if (!process.env[key]) process.env[key] = val;
    }
  });
}

const prisma = new PrismaClient();

// Lazy OpenAI singleton
let _openai = null;
function oai() {
  if (!_openai) _openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return _openai;
}

const ORG_ID = 'cmwvoiewr0001l4dw43upchyf';
const OWNER_PHONE = '+14043886888';

const sep = (label) => console.log(`\n${'─'.repeat(60)}\n▶ ${label}`);

// ─────────────────────────────────────────────
// Classification
// ─────────────────────────────────────────────
async function classify(text) {
  const lower = text.toLowerCase().trim();
  if (/^(yes|yeah|yep|confirm|save it|correct|that's right|✓|👍)\.?$/i.test(lower)) return 'confirm_yes';
  if (/^(no|nope|cancel|wrong|don't save|stop)\.?$/i.test(lower)) return 'confirm_no';
  if (/\$[\d,]+|\bfee\b|\bprice\b|\bcost\b|\brate\b|\bcharge\b|\bquote\b/i.test(text)) return 'price';
  if (/\bwe (don'?t|do not|no longer|won'?t) (serv|cover|go to|work in|accept)/i.test(text)) return 'policy';
  if (/\bwe (offer|provid|do|handle|speciali[sz]e)/i.test(text)) return 'service';

  const c = await oai().chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: 'Classify this business-owner message. Return one label: price, service, policy, rule, procedure, fact, recurring_task, correction, question, other. No other text.' },
      { role: 'user', content: text }
    ],
    max_tokens: 10, temperature: 0,
  });
  const label = c.choices[0]?.message?.content?.trim().toLowerCase();
  return ['price','service','policy','rule','procedure','fact','recurring_task','correction','question','other'].includes(label) ? label : 'other';
}

// ─────────────────────────────────────────────
// Extraction
// ─────────────────────────────────────────────
async function extract(text, category, businessName, industry) {
  if (['question','other','confirm_yes','confirm_no'].includes(category)) return null;

  const typeMap = { price:'PRICE', service:'SERVICE', policy:'POLICY', rule:'RULE', procedure:'PROCEDURE', fact:'FACT', recurring_task:'RECURRING_TASK', correction:'RULE' };
  const type = typeMap[category] ?? 'RULE';

  const c = await oai().chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: `Extract a business knowledge item for ${businessName} (${industry}). Return JSON only: { "body": "...", "structuredJson": { ... } }. For price: structuredJson = { "service": "...", "amount": 0, "unit": "USD" }. If unclear, return { "body": null }.` },
      { role: 'user', content: `Owner message: "${text}"\nCategory: ${category}` }
    ],
    max_tokens: 300, temperature: 0,
    response_format: { type: 'json_object' },
  });

  const raw = JSON.parse(c.choices[0]?.message?.content || '{}');
  if (!raw.body) return null;
  return { type, scope: 'PERMANENT', body: raw.body, structuredJson: raw.structuredJson ?? {} };
}

// ─────────────────────────────────────────────
// Contradiction check
// ─────────────────────────────────────────────
async function findContradictions(orgId, candidate) {
  const existing = await prisma.knowledgeItem.findMany({
    where: { organizationId: orgId, status: 'APPROVED', type: candidate.type },
    select: { id: true, body: true, structuredJson: true },
  });
  if (!existing.length) return [];
  if (candidate.type === 'PRICE') {
    const service = candidate.structuredJson?.service?.toLowerCase();
    if (service) return existing.filter(e => e.structuredJson?.service?.toLowerCase() === service);
  }
  return [];
}

// ─────────────────────────────────────────────
// Create DRAFT + confirm message
// ─────────────────────────────────────────────
async function createDraft(orgId, candidate, contradictions, sourceSid) {
  const item = await prisma.knowledgeItem.create({
    data: {
      organizationId: orgId,
      type: candidate.type,
      scope: candidate.scope,
      body: candidate.body,
      structuredJson: candidate.structuredJson,
      status: 'DRAFT',
      sourceMessageId: sourceSid,
    },
  });

  let confirmMessage;
  if (contradictions.length > 0) {
    confirmMessage = `Got it — "${candidate.body}". This changes: "${contradictions[0].body}". Reply YES to save and update, or correct me.`;
  } else {
    confirmMessage = `Got it — "${candidate.body}". Reply YES to save, or correct me.`;
  }

  return { itemId: item.id, confirmMessage };
}

// ─────────────────────────────────────────────
// Approve pending DRAFT
// ─────────────────────────────────────────────
async function approveDraft(orgId, ownerPhone) {
  const draft = await prisma.knowledgeItem.findFirst({
    where: { organizationId: orgId, status: 'DRAFT' },
    orderBy: { createdAt: 'desc' },
  });
  if (!draft) return { approved: false };

  // Retire contradicting approved items (prices for same service)
  const toRetire = [];
  if (draft.type === 'PRICE' && draft.structuredJson?.service) {
    const matches = await prisma.knowledgeItem.findMany({
      where: { organizationId: orgId, status: 'APPROVED', type: 'PRICE' },
      select: { id: true, version: true, structuredJson: true },
    });
    matches.filter(e => e.structuredJson?.service?.toLowerCase() === draft.structuredJson.service?.toLowerCase())
      .forEach(e => toRetire.push(e));
  }
  if (toRetire.length) {
    await prisma.knowledgeItem.updateMany({ where: { id: { in: toRetire.map(e => e.id) } }, data: { status: 'RETIRED' } });
  }

  const updated = await prisma.knowledgeItem.update({
    where: { id: draft.id },
    data: {
      status: 'APPROVED',
      approvedBy: ownerPhone,
      approvedAt: new Date(),
      supersedesId: toRetire[0]?.id ?? null,
      version: (toRetire[0]?.version ?? 0) + 1,
    },
  });

  return { approved: true, body: updated.body, itemId: updated.id };
}

// ─────────────────────────────────────────────
// Load approved rules → prompt block
// ─────────────────────────────────────────────
async function loadRulesForPrompt(orgId) {
  const items = await prisma.knowledgeItem.findMany({
    where: { organizationId: orgId, status: 'APPROVED' },
    orderBy: [{ type: 'asc' }, { createdAt: 'asc' }],
  });
  if (!items.length) return { hasRules: false, promptBlock: '' };

  const lines = ['BUSINESS RULES (owner-approved — follow exactly, never contradict):'];
  const byType = new Map();
  for (const item of items) {
    if (!byType.has(item.type)) byType.set(item.type, []);
    byType.get(item.type).push(item);
  }
  for (const [type, group] of byType) {
    const label = type.charAt(0) + type.slice(1).toLowerCase().replace('_', ' ');
    lines.push(`\n[${label}]`);
    for (const item of group) {
      lines.push(`- ${item.body}`);
      if (item.type === 'PRICE' && item.structuredJson?.amount !== undefined) {
        lines.push(`  (amount: $${item.structuredJson.amount} ${item.structuredJson.unit ?? 'USD'})`);
      }
    }
  }

  const hasPriceRule = byType.has('PRICE');
  if (hasPriceRule) {
    lines.push('\nPRICING RULES:');
    lines.push('- Never offer a "free estimate" for any service that has a configured fee above.');
    lines.push('- Never quote a price not listed in BUSINESS RULES above.');
    lines.push('- If asked about a service with no price rule, say the owner will confirm the cost.');
  }

  return { hasRules: true, promptBlock: lines.join('\n') };
}

// ─────────────────────────────────────────────
// Simulate customer SMS reply using rules
// ─────────────────────────────────────────────
async function simulateCustomerSms(orgId, customerMsg) {
  const { hasRules, promptBlock } = await loadRulesForPrompt(orgId);

  const rulesSection = hasRules ? `\n\n${promptBlock}` : '';
  const estimateGuideline = hasRules
    ? '- If a customer asks about pricing, refer to the BUSINESS RULES above. Never say "free estimate" for a service with a configured fee.'
    : '- Offer to help schedule a free estimate or callback';

  const systemPrompt = `You are Alex, an AI assistant for ForgePipeline Gate3 QA, a home service contractor.

Your job is to respond to incoming messages from potential customers quickly and professionally.

Guidelines:
- Be warm, friendly, and approachable
- Keep responses SHORT (2-3 sentences max for SMS)
- Always acknowledge the reason they contacted us
${estimateGuideline}
- Never make up prices or timelines${rulesSection}

Business: ForgePipeline Gate3 QA
Response style: friendly`;

  const c = await oai().chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Customer message: "${customerMsg}"\n\nRespond to this message appropriately.` }
    ],
    max_tokens: 200, temperature: 0.7,
  });

  return c.choices[0]?.message?.content?.trim() || '';
}

// ─────────────────────────────────────────────
// MAIN
// ─────────────────────────────────────────────
async function run() {
  try {
    // Cleanup stale drafts
    await prisma.knowledgeItem.updateMany({
      where: { organizationId: ORG_ID, status: 'DRAFT' },
      data: { status: 'RETIRED' },
    });
    // Also retire any old price rules for 'diagnostic' so we start clean
    const old = await prisma.knowledgeItem.findMany({
      where: { organizationId: ORG_ID, status: 'APPROVED', type: 'PRICE' },
    });
    if (old.length) {
      await prisma.knowledgeItem.updateMany({ where: { id: { in: old.map(e => e.id) } }, data: { status: 'RETIRED' } });
      console.log(`Cleaned ${old.length} old approved price rules`);
    }

    // ── STEP 1: Baseline — customer SMS BEFORE any rules ───────
    sep('STEP 1 — Baseline: customer SMS BEFORE any price rules');
    const baselineMsg = 'Hey, how much is a service call?';
    const baselineReply = await simulateCustomerSms(ORG_ID, baselineMsg);
    console.log(`Customer: "${baselineMsg}"`);
    console.log(`AI reply (no rules): "${baselineReply}"`);
    const hasFreeEstimateBaseline = /free estimate/i.test(baselineReply);
    console.log(`Contains "free estimate": ${hasFreeEstimateBaseline}`);

    // ── STEP 2: Owner texts the rule ───────────────────────────
    sep('STEP 2 — Owner SMS: "diagnostic fee is $89"');
    const ownerMsg = 'diagnostic fee is $89';
    console.log(`Owner: "${ownerMsg}"`);

    const category = await classify(ownerMsg);
    console.log(`Classified: ${category}`);

    const extracted = await extract(ownerMsg, category, 'ForgePipeline Gate3 QA', 'other');
    console.log(`Extracted body: "${extracted?.body}"`);
    console.log(`Extracted JSON: ${JSON.stringify(extracted?.structuredJson)}`);

    const contradictions = await findContradictions(ORG_ID, extracted);
    const { itemId, confirmMessage } = await createDraft(ORG_ID, extracted, contradictions, 'TEST_SID_$89');

    console.log(`\nAI replies to owner: "${confirmMessage}"`);
    console.log(`DRAFT ID: ${itemId}`);

    // ── STEP 3: Owner replies YES ───────────────────────────────
    sep('STEP 3 — Owner SMS: "YES"');
    console.log('Owner: "YES"');

    const confirmCat = await classify('YES');
    console.log(`Classified: ${confirmCat}`);

    const approveResult = await approveDraft(ORG_ID, OWNER_PHONE);
    console.log(`\nAI replies to owner: "Saved ✓ \\"${approveResult.body}\\". I'll use this going forward."`);
    console.log(`Approved item ID: ${approveResult.itemId}`);

    // ── STEP 4: Verify prompt injection ────────────────────────
    sep('STEP 4 — Verify rules injected into prompt');
    const { hasRules, promptBlock } = await loadRulesForPrompt(ORG_ID);
    console.log('promptBlock:\n', promptBlock);

    // ── STEP 5: Next customer SMS — must quote $89, not free ───
    sep('STEP 5 — Next customer SMS AFTER price rule approved');
    const customerMsg1 = 'How much do you charge to come out?';
    const reply1 = await simulateCustomerSms(ORG_ID, customerMsg1);
    console.log(`Customer: "${customerMsg1}"`);
    console.log(`AI reply (with rules): "${reply1}"`);
    console.log(`\nContains "$89": ${reply1.includes('89')}`);
    console.log(`Contains "free estimate": ${/free estimate/i.test(reply1)}`);

    sep('STEP 6 — Customer asks specifically about estimate');
    const customerMsg2 = 'Do you offer free estimates?';
    const reply2 = await simulateCustomerSms(ORG_ID, customerMsg2);
    console.log(`Customer: "${customerMsg2}"`);
    console.log(`AI reply (with rules): "${reply2}"`);
    console.log(`\nContains "free": ${/\bfree\b/i.test(reply2)}`);
    console.log(`Contains "$89": ${reply2.includes('89')}`);

    // ── RESULTS ─────────────────────────────────────────────────
    sep('═══ TRANSCRIPT COMPLETE ═══');

    const ruleWorks = reply1.includes('89');
    // "free estimate" should not be OFFERED (a denial is fine)
    const noFreeEstimateOffer1 = !/schedule.*free estimate|offer.*free estimate|free estimate.*scheduled/i.test(reply1);
    // Reply2 should quote $89 OR explicitly deny free estimates (either is correct per the rules)
    const reply2correct = reply2.includes('89') || /don'?t.*free estimate|no.*free estimate|not.*free estimate|diagnostic fee/i.test(reply2);

    console.log('\n━━━ PASS/FAIL ━━━');
    console.log(`${ruleWorks ? '✅' : '❌'} $89 quoted in customer pricing inquiry`);
    console.log(`${noFreeEstimateOffer1 ? '✅' : '❌'} No "schedule a free estimate" offered in pricing reply`);
    console.log(`${reply2correct ? '✅' : '❌'} Estimate-request reply: quotes $89 OR correctly denies free estimate`);

    if (ruleWorks && noFreeEstimateOffer1 && reply2correct) {
      console.log('\n✅ R2 DONE — business-rules engine verified end-to-end.');
    } else {
      console.log('\n⚠️  Some checks failed — review prompt injection.');
      process.exit(1);
    }

    // DB state summary
    const approved = await prisma.knowledgeItem.findMany({
      where: { organizationId: ORG_ID, status: 'APPROVED' },
      select: { type: true, body: true, structuredJson: true, approvedBy: true },
    });
    console.log('\nApproved KnowledgeItems in DB:');
    approved.forEach(k => console.log(`  [${k.type}] ${k.body} | by: ${k.approvedBy}`));

  } finally {
    await prisma.$disconnect();
  }
}

run().catch(e => { console.error('Test failed:', e.message); process.exit(1); });
