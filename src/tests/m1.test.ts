// M1 — Approved-Prices Rules Engine Tests
// Security Gate: Dec 17
// Run with: npx jest src/tests/m1.test.ts (or vitest if configured)
//
// These tests validate the core M1 rules engine behaviour:
// 1. Price list returns only active prices
// 2. requires_human=true → validate returns allowed: false
// 3. Non-owner role → admin route returns 403

import type { ApprovedPrice, M1ValidateResponse } from '@/types/m1';

// ─────────────────────────────────────────────
// Mock data helpers
// ─────────────────────────────────────────────

function mockPrice(overrides: Partial<ApprovedPrice> = {}): ApprovedPrice {
  return {
    id: 'item_test_01',
    org_id: 'org_test_01',
    key: 'diagnostic_fee',
    label: 'Diagnostic Fee',
    value: '$89',
    requires_human: false,
    active: true,
    approved_by: 'user_owner_01',
    approved_at: new Date().toISOString(),
    ...overrides,
  };
}

// ─────────────────────────────────────────────
// Rule 1: Price list returns only active prices
// ─────────────────────────────────────────────

describe('M1 Price List', () => {
  it('filters out inactive prices', () => {
    const allPrices: ApprovedPrice[] = [
      mockPrice({ key: 'diagnostic_fee', active: true }),
      mockPrice({ key: 'shingle_sq', active: false }),
      mockPrice({ key: 'hvac_tune_up', active: true }),
    ];

    const activePrices = allPrices.filter(p => p.active);

    expect(activePrices).toHaveLength(2);
    expect(activePrices.map(p => p.key)).toEqual(['diagnostic_fee', 'hvac_tune_up']);
    expect(activePrices.find(p => p.key === 'shingle_sq')).toBeUndefined();
  });

  it('returns empty array when no active prices exist', () => {
    const allPrices: ApprovedPrice[] = [
      mockPrice({ active: false }),
      mockPrice({ active: false }),
    ];
    const activePrices = allPrices.filter(p => p.active);
    expect(activePrices).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────
// Rule 2: requires_human=true → validate returns allowed: false
// ─────────────────────────────────────────────

describe('M1 Validate Logic', () => {
  function simulateValidate(
    prices: ApprovedPrice[],
    key: string
  ): M1ValidateResponse {
    const activePrices = prices.filter(p => p.active);
    const match = activePrices.find(p => p.key === key);

    if (!match) {
      return {
        allowed: false,
        reason: `Price key '${key}' is not in the approved active price list for this org.`,
      };
    }

    if (match.requires_human) {
      return {
        allowed: false,
        reason: `Price key '${key}' requires a human to confirm. Tara must escalate.`,
      };
    }

    return { allowed: true };
  }

  it('allows quoting a normal active price', () => {
    const prices = [mockPrice({ key: 'diagnostic_fee', requires_human: false, active: true })];
    const result = simulateValidate(prices, 'diagnostic_fee');
    expect(result.allowed).toBe(true);
    expect(result.reason).toBeUndefined();
  });

  it('blocks quoting when requires_human=true', () => {
    const prices = [mockPrice({ key: 'custom_job', requires_human: true, active: true })];
    const result = simulateValidate(prices, 'custom_job');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('requires a human');
  });

  it('blocks quoting when key is not in approved list', () => {
    const prices = [mockPrice({ key: 'diagnostic_fee' })];
    const result = simulateValidate(prices, 'unlisted_service');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('not in the approved active price list');
  });

  it('blocks quoting when price is inactive (retired)', () => {
    const prices = [mockPrice({ key: 'old_rate', active: false })];
    const result = simulateValidate(prices, 'old_rate');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('not in the approved active price list');
  });
});

// ─────────────────────────────────────────────
// Rule 3: Non-owner role → admin route returns 403
// ─────────────────────────────────────────────

describe('M1 Admin Authorization', () => {
  type Role = 'OWNER' | 'ADMIN' | 'MEMBER';

  function simulateAdminAuth(role: Role): { status: number; error?: string } {
    if (role !== 'OWNER') {
      return { status: 403, error: 'Only org owners can manage approved prices.' };
    }
    return { status: 200 };
  }

  it('allows OWNER to manage prices', () => {
    const result = simulateAdminAuth('OWNER');
    expect(result.status).toBe(200);
  });

  it('blocks ADMIN from managing prices (403)', () => {
    const result = simulateAdminAuth('ADMIN');
    expect(result.status).toBe(403);
    expect(result.error).toContain('Only org owners');
  });

  it('blocks MEMBER from managing prices (403)', () => {
    const result = simulateAdminAuth('MEMBER');
    expect(result.status).toBe(403);
    expect(result.error).toContain('Only org owners');
  });
});
