/**
 * ForgePipeline — Business-Rules Engine (Knowledge Service)
 * Ref: FORGE-OS Architecture Update 002, §8 + §17-R2
 *
 * Pipeline for every owner message:
 *   classify → extract → contradiction-check → confirm → persist (approved)
 *
 * Runtime:
 *   loadApprovedRules(orgId) → inject into outbound prompt
 *
 * Security guardrails (§9):
 *   - Customer messages NEVER reach this pipeline.
 *   - Rules cannot override platform policy or compliance flags.
 *   - Only `approved` items are exposed to the runtime prompt.
 */

import OpenAI from 'openai';
import { prisma } from '@/lib/db/client';
import { KnowledgeItemType, KnowledgeItemScope, KnowledgeItemStatus } from '@prisma/client';

let _openai: OpenAI | null = null;
function getOpenAI(): OpenAI {
  if (!_openai) {
    _openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return _openai;
}

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────

export type ClassifiedOwnerMessage =
  | 'price'
  | 'service'
  | 'policy'
  | 'rule'
  | 'procedure'
  | 'fact'
  | 'recurring_task'
  | 'correction'
  | 'confirm_yes'
  | 'confirm_no'
  | 'question'
  | 'other';

export interface ExtractedKnowledgeItem {
  type: KnowledgeItemType;
  scope: KnowledgeItemScope;
  body: string; // human-readable plain language
  structuredJson: Record<string, unknown>;
}

export interface KnowledgeEngineResult {
  action: 'confirmed' | 'pending_confirm' | 'rejected' | 'approved_draft' | 'nothing';
  replyMessage: string;
  knowledgeItemId?: string;
}

// ─────────────────────────────────────────────
// STEP 1 — CLASSIFY
// ─────────────────────────────────────────────

/**
 * Fast classification: regex first, LLM fallback.
 * Returns a category that drives extraction and flow.
 */
export async function classifyOwnerMessage(text: string): Promise<ClassifiedOwnerMessage> {
  const lower = text.toLowerCase().trim();

  // Quick YES/NO confirm checks first
  if (/^(yes|yeah|yep|confirm|save it|correct|that's right|✓|👍)\.?$/i.test(lower)) {
    return 'confirm_yes';
  }
  if (/^(no|nope|cancel|wrong|don't save|stop)\.?$/i.test(lower)) {
    return 'confirm_no';
  }

  // Regex fast-path for common patterns
  if (/\$[\d,]+|\bfee\b|\bprice\b|\bcost\b|\brate\b|\bcharge\b|\bquote\b/i.test(text)) {
    return 'price';
  }
  if (/\bwe (don'?t|do not|no longer|won'?t) (serv|cover|go to|work in|accept)/i.test(text)) {
    return 'policy';
  }
  if (/\bwe (offer|provid|do|handle|speciali[sz]e)/i.test(text)) {
    return 'service';
  }
  if (/\bstep[s]?\b|\bprocess\b|\bhow (we|to)\b|\bprocedure\b/i.test(text)) {
    return 'procedure';
  }

  // LLM fallback for ambiguous messages
  try {
    const completion = await getOpenAI().chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content:
            'You classify messages from a business owner teaching their AI employee. ' +
            'Return exactly one label from: price, service, policy, rule, procedure, fact, recurring_task, correction, question, other. ' +
            'No other text.',
        },
        { role: 'user', content: text },
      ],
      max_tokens: 10,
      temperature: 0,
    });

    const label = completion.choices[0]?.message?.content?.trim().toLowerCase();
    const valid: ClassifiedOwnerMessage[] = [
      'price', 'service', 'policy', 'rule', 'procedure',
      'fact', 'recurring_task', 'correction', 'question', 'other',
    ];
    if (valid.includes(label as ClassifiedOwnerMessage)) {
      return label as ClassifiedOwnerMessage;
    }
  } catch {
    // fall through
  }

  return 'other';
}

// ─────────────────────────────────────────────
// STEP 2 — EXTRACT
// ─────────────────────────────────────────────

/**
 * Extract a structured KnowledgeItem draft from the owner's message.
 * Returns null if nothing actionable can be extracted.
 */
export async function extractKnowledgeItem(
  text: string,
  category: ClassifiedOwnerMessage,
  businessName: string,
  industry: string,
): Promise<ExtractedKnowledgeItem | null> {
  if (category === 'question' || category === 'other') return null;
  if (category === 'confirm_yes' || category === 'confirm_no') return null;

  const typeMap: Record<string, KnowledgeItemType> = {
    price: KnowledgeItemType.PRICE,
    service: KnowledgeItemType.SERVICE,
    policy: KnowledgeItemType.POLICY,
    rule: KnowledgeItemType.RULE,
    procedure: KnowledgeItemType.PROCEDURE,
    fact: KnowledgeItemType.FACT,
    recurring_task: KnowledgeItemType.RECURRING_TASK,
    correction: KnowledgeItemType.RULE, // corrections override existing rules
  };

  const itemType = typeMap[category] ?? KnowledgeItemType.RULE;

  const systemPrompt = `You extract business knowledge items for ${businessName} (${industry}).
Return JSON with these fields (no markdown, no extra text):
{
  "body": "Plain language summary of the rule/fact (1 sentence, complete)",
  "structuredJson": {
    // For price: { "service": "...", "amount": 0, "unit": "USD", "notes": "..." }
    // For service: { "serviceName": "...", "description": "...", "available": true|false }
    // For policy: { "policy": "...", "applies_to": "...", "value": "..." }
    // For other types: relevant key-value pairs
  }
}
If you cannot extract a clear item, return { "body": null, "structuredJson": null }.`;

  try {
    const completion = await getOpenAI().chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Owner message: "${text}"\nCategory: ${category}` },
      ],
      max_tokens: 300,
      temperature: 0,
      response_format: { type: 'json_object' },
    });

    const raw = JSON.parse(completion.choices[0]?.message?.content || '{}');
    if (!raw.body) return null;

    return {
      type: itemType,
      scope: KnowledgeItemScope.PERMANENT,
      body: raw.body as string,
      structuredJson: raw.structuredJson ?? {},
    };
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────
// STEP 3 — CONTRADICTION CHECK
// ─────────────────────────────────────────────

/**
 * Find any existing approved KnowledgeItems that this new item might contradict.
 */
export async function findContradictions(
  organizationId: string,
  candidate: ExtractedKnowledgeItem,
): Promise<{ id: string; body: string }[]> {
  const existing = await prisma.knowledgeItem.findMany({
    where: { organizationId, status: KnowledgeItemStatus.APPROVED, type: candidate.type },
    select: { id: true, body: true, structuredJson: true },
  });
  if (!existing.length) return [];

  // For prices: same service name = contradiction
  if (candidate.type === KnowledgeItemType.PRICE) {
    const service = (candidate.structuredJson?.service as string)?.toLowerCase();
    if (service) {
      return existing.filter((e) => {
        const sj = e.structuredJson as Record<string, unknown> | null;
        return (sj?.service as string)?.toLowerCase() === service;
      });
    }
  }

  // For other types: LLM contradiction check (keep it cheap — only called when existing items exist)
  if (existing.length > 0) {
    const bodyList = existing.map((e, i) => `${i + 1}. "${e.body}"`).join('\n');
    try {
      const check = await getOpenAI().chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'user',
            content: `Does the new rule contradict any of the existing rules? Answer with the numbers that conflict (comma-separated), or "none".

New rule: "${candidate.body}"

Existing rules:
${bodyList}`,
          },
        ],
        max_tokens: 30,
        temperature: 0,
      });

      const ans = completion_text(check);
      if (ans === 'none') return [];

      const indices = ans.split(/[,\s]+/).map((n) => parseInt(n) - 1).filter((n) => n >= 0 && n < existing.length);
      return indices.map((i) => ({ id: existing[i].id, body: existing[i].body }));
    } catch {
      return [];
    }
  }

  return [];
}

function completion_text(c: OpenAI.Chat.ChatCompletion): string {
  return c.choices[0]?.message?.content?.trim().toLowerCase() ?? 'none';
}

// ─────────────────────────────────────────────
// STEP 4 — CREATE DRAFT + CONFIRM MESSAGE
// ─────────────────────────────────────────────

/**
 * Save a DRAFT KnowledgeItem and return the confirmation message to send back.
 */
export async function createDraftAndConfirm(
  organizationId: string,
  candidate: ExtractedKnowledgeItem,
  contradictions: { id: string; body: string }[],
  sourceMessageSid: string,
): Promise<{ itemId: string; confirmMessage: string }> {
  // Retire contradicting items (they'll be superseded on approval)
  // We don't retire yet — only on YES confirm.

  const item = await prisma.knowledgeItem.create({
    data: {
      organizationId,
      type: candidate.type,
      scope: candidate.scope,
      body: candidate.body,
      structuredJson: candidate.structuredJson as any,
      status: KnowledgeItemStatus.DRAFT,
      sourceMessageId: sourceMessageSid,
    },
  });

  let confirmMessage: string;

  if (contradictions.length > 0) {
    const oldBody = contradictions[0].body;
    confirmMessage =
      `Got it — "${candidate.body}". This changes: "${oldBody}". ` +
      `Reply YES to save and update, or correct me.`;
  } else {
    confirmMessage =
      `Got it — "${candidate.body}". Reply YES to save, or correct me.`;
  }

  return { itemId: item.id, confirmMessage };
}

// ─────────────────────────────────────────────
// STEP 5 — APPROVE PENDING DRAFT
// ─────────────────────────────────────────────

/**
 * Find the most recent pending DRAFT for this org and approve it.
 * Called when owner replies YES.
 */
export async function approvePendingDraft(
  organizationId: string,
  approvedByPhone: string,
): Promise<{ approved: true; body: string; itemId: string } | { approved: false }> {
  const draft = await prisma.knowledgeItem.findFirst({
    where: { organizationId, status: KnowledgeItemStatus.DRAFT },
    orderBy: { createdAt: 'desc' },
  });

  if (!draft) return { approved: false };

  // Retire any contradicting approved items of the same type
  // (match by service name for prices, or by body similarity)
  const toRetire = await findContradictingApproved(organizationId, draft);
  if (toRetire.length > 0) {
    await prisma.knowledgeItem.updateMany({
      where: { id: { in: toRetire.map((r) => r.id) }, organizationId },
      data: { status: KnowledgeItemStatus.RETIRED },
    });
  }

  const updated = await prisma.knowledgeItem.update({
    where: { id: draft.id },
    data: {
      status: KnowledgeItemStatus.APPROVED,
      approvedBy: approvedByPhone,
      approvedAt: new Date(),
      supersedesId: toRetire[0]?.id ?? null,
      version: (toRetire[0]?.version ?? 0) + 1,
    },
  });

  return { approved: true, body: updated.body, itemId: updated.id };
}

async function findContradictingApproved(
  organizationId: string,
  draft: { type: KnowledgeItemType; structuredJson: unknown },
): Promise<{ id: string; version: number }[]> {
  const existing = await prisma.knowledgeItem.findMany({
    where: { organizationId, status: KnowledgeItemStatus.APPROVED, type: draft.type },
    select: { id: true, version: true, structuredJson: true },
  });

  if (draft.type === KnowledgeItemType.PRICE) {
    const service = ((draft.structuredJson as Record<string, unknown>)?.service as string)?.toLowerCase();
    if (service) {
      return existing.filter((e) => {
        const sj = e.structuredJson as Record<string, unknown> | null;
        return (sj?.service as string)?.toLowerCase() === service;
      });
    }
  }

  return [];
}

/**
 * Reject (retire) the most recent DRAFT for this org.
 * Called when owner replies NO or sends a correction.
 */
export async function rejectPendingDraft(organizationId: string): Promise<boolean> {
  const draft = await prisma.knowledgeItem.findFirst({
    where: { organizationId, status: KnowledgeItemStatus.DRAFT },
    orderBy: { createdAt: 'desc' },
  });

  if (!draft) return false;

  await prisma.knowledgeItem.update({
    where: { id: draft.id },
    data: { status: KnowledgeItemStatus.RETIRED },
  });

  return true;
}

// ─────────────────────────────────────────────
// RUNTIME — LOAD APPROVED RULES FOR PROMPT
// ─────────────────────────────────────────────

export interface ApprovedRuleSet {
  hasRules: boolean;
  promptBlock: string; // inject directly into system prompt
}

/**
 * Load all approved KnowledgeItems for an org and format them
 * for injection into the AI system prompt.
 *
 * This is the fix for the "FREE estimate" bug:
 * approved prices override the default "offer a free estimate" text.
 */
export async function loadApprovedRulesForPrompt(organizationId: string): Promise<ApprovedRuleSet> {
  const items = await prisma.knowledgeItem.findMany({
    where: { organizationId, status: KnowledgeItemStatus.APPROVED },
    orderBy: [{ type: 'asc' }, { createdAt: 'asc' }],
  });

  if (!items.length) {
    return { hasRules: false, promptBlock: '' };
  }

  const lines: string[] = ['BUSINESS RULES (owner-approved — follow exactly, never contradict):'];

  // Group by type for readability
  const byType = new Map<string, typeof items>();
  for (const item of items) {
    const key = item.type;
    if (!byType.has(key)) byType.set(key, []);
    byType.get(key)!.push(item);
  }

  for (const [type, group] of byType) {
    const label = type.charAt(0) + type.slice(1).toLowerCase().replace('_', ' ');
    lines.push(`\n[${label}]`);
    for (const item of group) {
      lines.push(`- ${item.body}`);
      // For prices: surface the structured data explicitly
      if (item.type === KnowledgeItemType.PRICE && item.structuredJson) {
        const sj = item.structuredJson as Record<string, unknown>;
        if (sj.amount !== undefined) {
          lines.push(`  (amount: $${sj.amount} ${sj.unit ?? 'USD'})`);
        }
      }
    }
  }

  // Runtime constraints — always appended when ANY approved item exists.
  // Positive framing: tell the AI what TO do when asked about pricing/estimates.
  lines.push('\nRUNTIME CONSTRAINTS (enforced, non-negotiable):');
  lines.push('- For ANY question about pricing, estimates, or cost — respond by stating only the specific approved facts above, then offer a callback. Nothing else.');
  lines.push('- If a customer asks \'do you offer free estimates?\' or anything similar: do NOT answer yes or no. State only the approved price (e.g. \'Our diagnostic fee is $89\') and offer to call back.');
  lines.push('- Never say \'free estimate\', \'no-cost estimate\', or any variation — not as an offer, not as a denial, not in any form.');
  lines.push('- Never state what a service costs unless the exact amount is listed above.');
  lines.push('- If a customer asks about a price not listed above, say: \'I will have someone follow up with you on that.\' Do not guess.');

  return { hasRules: true, promptBlock: lines.join('\n') };
}

// ─────────────────────────────────────────────
// MAIN ENTRY — process one owner SMS
// ─────────────────────────────────────────────

export interface OwnerSmsInput {
  organizationId: string;
  ownerPhone: string;
  messageBody: string;
  messageSid: string;
  businessName: string;
  industry: string;
}

/**
 * Full pipeline: classify → (yes/no branch) OR (extract → contradiction → draft → confirm).
 * Returns the reply to send back to the owner.
 */
export async function processOwnerSms(input: OwnerSmsInput): Promise<KnowledgeEngineResult> {
  const { organizationId, ownerPhone, messageBody, messageSid, businessName, industry } = input;

  const category = await classifyOwnerMessage(messageBody);

  // ── YES: approve pending draft ──────────────────────────────
  if (category === 'confirm_yes') {
    const result = await approvePendingDraft(organizationId, ownerPhone);
    if (!result.approved) {
      return {
        action: 'nothing',
        replyMessage: "No pending rule to confirm. Send me a business rule to save first.",
      };
    }
    return {
      action: 'confirmed',
      replyMessage: `Saved ✓ "${result.body}". I'll use this going forward.`,
      knowledgeItemId: result.itemId,
    };
  }

  // ── NO: reject pending draft ────────────────────────────────
  if (category === 'confirm_no') {
    await rejectPendingDraft(organizationId);
    return {
      action: 'rejected',
      replyMessage: "Cancelled. Send me the correct version and I'll draft it again.",
    };
  }

  // ── Classify as non-actionable ──────────────────────────────
  if (category === 'question' || category === 'other') {
    return {
      action: 'nothing',
      replyMessage: '',
    };
  }

  // ── Extract → contradiction → draft → confirm ───────────────
  const extracted = await extractKnowledgeItem(messageBody, category, businessName, industry);
  if (!extracted) {
    return {
      action: 'nothing',
      replyMessage: "I couldn't quite parse that as a business rule. Can you rephrase it?",
    };
  }

  const contradictions = await findContradictions(organizationId, extracted);

  const { itemId, confirmMessage } = await createDraftAndConfirm(
    organizationId,
    extracted,
    contradictions,
    messageSid,
  );

  return {
    action: 'pending_confirm',
    replyMessage: confirmMessage,
    knowledgeItemId: itemId,
  };
}
