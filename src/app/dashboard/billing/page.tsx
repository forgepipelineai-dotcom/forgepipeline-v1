// ForgePipeline AI — Billing Page
// Shows plan from DB, trial status, Stripe portal link.
'use client';

// Feature flags -- flip when Security Gate is signed
const FLAGS = {
  SECURITY_GATE_SIGNED: false, // when true: enable Stripe checkout CTAs and trial language
};

import { useEffect, useState } from 'react';

const C = {
  surface: '#13161C',
  border: '#1E2229',
  copper: '#B87333',
  text: '#F9FAFB',
  muted: '#6B7280',
  green: '#10B981',
  amber: '#F59E0B',
};

interface BillingInfo {
  plan: string;
  planStatus: string;
  trialEndsAt: string | null;
  stripeCustomerId: string | null;
}

const PLANS: { id: string; name: string; price: number; tagline: string; features: string[] }[] = [
  {
    id: 'STARTER',
    name: 'Starter',
    price: 297,
    tagline: 'Perfect for single-location businesses',
    features: [
      'Tara AI call answering (unlimited)',
      'Live call transcripts',
      '1 business location',
      'Lead pipeline dashboard',
      'Basic knowledge base',
      'Email support',
    ],
  },
  {
    id: 'PRO',
    name: 'Growth',
    price: 597,
    tagline: 'Best for growing operations',
    features: [
      'Everything in Starter',
      'Up to 3 locations',
      'Advanced knowledge base',
      'Custom Tara persona',
      'Priority support',
      'API access',
    ],
  },
  {
    id: 'AGENCY',
    name: 'Professional',
    price: 997,
    tagline: 'Unlimited scale + white-label',
    features: [
      'Everything in Growth',
      'Unlimited locations',
      'White-label ready',
      'Sub-account management',
      'Dedicated account manager',
    ],
  },
];

export default function BillingPage() {
  const [billing, setBilling] = useState<BillingInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [portalLoading, setPortalLoading] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/dashboard/metrics');
        if (res.status === 401) {
          window.location.href = '/auth/login?callbackUrl=/dashboard/billing';
          return;
        }
        const data = (await res.json()) as { billing?: { plan?: string; planStatus?: string; stripeCustomerId?: string } };
        const b = data.billing;
        // Also check dashboard endpoint for trialEndsAt
        const dRes = await fetch('/api/dashboard');
        const dData = dRes.ok ? (await dRes.json()) as { org?: { plan?: string; planStatus?: string; trialEndsAt?: string } } : null;
        setBilling({
          plan: (dData?.org?.plan ?? b?.plan ?? 'STARTER').toUpperCase(),
          planStatus: (dData?.org?.planStatus ?? b?.planStatus ?? 'TRIAL').toUpperCase(),
          trialEndsAt: dData?.org?.trialEndsAt ?? null,
          stripeCustomerId: b?.stripeCustomerId ?? null,
        });
      } catch {
        setBilling({ plan: 'STARTER', planStatus: 'TRIAL', trialEndsAt: null, stripeCustomerId: null });
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function handlePortal() {
    setPortalLoading(true);
    setError('');
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error ?? 'Could not open billing portal.');
        return;
      }
      window.location.href = data.url;
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setPortalLoading(false);
    }
  }

  async function handleUpgrade(planId: string) {
    setCheckoutPlan(planId);
    setError('');
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: planId.toLowerCase() }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error ?? 'Failed to start checkout.');
        return;
      }
      window.location.href = data.url;
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setCheckoutPlan(null);
    }
  }

  const trialDaysLeft = billing?.trialEndsAt
    ? Math.max(0, Math.ceil((new Date(billing.trialEndsAt).getTime() - Date.now()) / 86400000))
    : null;

  const isActive = billing?.planStatus === 'ACTIVE' || billing?.planStatus === 'TRIALING';
  const isTrial = billing?.planStatus === 'TRIAL';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 1000 }}>

      {/* Header */}
      <div>
        <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>Billing & Plan</h1>
        <p style={{ color: C.muted, margin: '4px 0 0', fontSize: 14 }}>Manage your subscription and billing details</p>
      </div>

      {/* Trial banner */}
      {isTrial && trialDaysLeft !== null && (
        <div
          style={{
            background: '#451A03',
            border: `1px solid ${C.amber}`,
            borderRadius: 12,
            padding: '14px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span style={{ color: C.amber, fontSize: 14, fontWeight: 600 }}>
            ⏳ Trial ends in {trialDaysLeft} day{trialDaysLeft !== 1 ? 's' : ''} — upgrade to keep Tara active
          </span>
        </div>
      )}

      {error && (
        <div style={{ background: '#7F1D1D', border: '1px solid #EF4444', borderRadius: 10, padding: '12px 16px', color: '#FCA5A5', fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Current plan */}
      {!loading && billing && (
        <div
          style={{
            background: C.surface,
            border: `1px solid ${C.border}`,
            borderRadius: 16,
            padding: '24px 28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div>
            <div style={{ fontSize: 12, color: C.muted, marginBottom: 4, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Current Plan</div>
            <div style={{ fontSize: 24, fontWeight: 800 }}>
              {PLANS.find((p) => p.id === billing.plan)?.name ?? billing.plan}
            </div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>
              {isTrial ? `Trial · ${trialDaysLeft ?? 0} days left` : isActive ? 'Active subscription' : billing.planStatus}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {billing.stripeCustomerId && (
              <button
                onClick={() => void handlePortal()}
                disabled={portalLoading}
                style={{
                  background: 'transparent',
                  border: `1px solid ${C.copper}`,
                  color: C.copper,
                  borderRadius: 10,
                  padding: '10px 20px',
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                  opacity: portalLoading ? 0.6 : 1,
                }}
              >
                {portalLoading ? 'Opening…' : 'Manage Billing →'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Plan cards */}
      <div>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 16 }}>Choose a Plan</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
          {PLANS.map((plan) => {
            const isCurrent = billing?.plan === plan.id;
            const isLoading = checkoutPlan === plan.id;
            return (
              <div
                key={plan.id}
                style={{
                  background: C.surface,
                  border: `1px solid ${isCurrent ? C.copper : C.border}`,
                  borderRadius: 16,
                  padding: '24px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 16,
                  position: 'relative',
                }}
              >
                {isCurrent && (
                  <span
                    style={{
                      position: 'absolute',
                      top: -12,
                      left: 20,
                      background: C.copper,
                      color: '#0B0D10',
                      fontSize: 11,
                      fontWeight: 700,
                      letterSpacing: '0.07em',
                      padding: '3px 10px',
                      borderRadius: 20,
                      textTransform: 'uppercase',
                    }}
                  >
                    Current Plan
                  </span>
                )}
                <div>
                  <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{plan.name}</h3>
                  <p style={{ color: C.muted, fontSize: 13, margin: '4px 0 0' }}>{plan.tagline}</p>
                </div>
                <div>
                  <span style={{ fontSize: 36, fontWeight: 800 }}>${plan.price}</span>
                  <span style={{ color: C.muted, fontSize: 14 }}>/mo</span>
                </div>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {plan.features.map((f) => (
                    <li key={f} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, color: '#D1D5DB' }}>
                      <span style={{ color: C.green, flexShrink: 0 }}>✓</span>
                      {f}
                    </li>
                  ))}
                </ul>
                {FLAGS.SECURITY_GATE_SIGNED ? <button
                  onClick={() => !isCurrent && void handleUpgrade(plan.id)}
                  disabled={isCurrent || isLoading || loading}
                  style={{
                    marginTop: 'auto',
                    background: isCurrent ? '#1E2229' : C.copper,
                    color: isCurrent ? C.muted : '#0B0D10',
                    border: 'none',
                    borderRadius: 10,
                    padding: '12px 0',
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: isCurrent ? 'not-allowed' : 'pointer',
                    opacity: isLoading ? 0.7 : 1,
                  }}
                >
                  {isLoading ? 'Redirecting...' : isCurrent ? 'Current Plan' : `Upgrade to ${plan.name}`}
                </button> : isCurrent ? (
                  <button disabled style={{ marginTop: 'auto', background: '#1E2229', color: '#6B7280', border: 'none', borderRadius: 10, padding: '12px 0', fontSize: 14, fontWeight: 700, cursor: 'not-allowed', width: '100%' }}>Current Plan</button>
                ) : (
                  <a href="https://cal.com/trevorgreen" target="_blank" rel="noopener noreferrer" style={{ marginTop: 'auto', display: 'block', background: '#B87333', color: '#0B0D10', borderRadius: 10, padding: '12px 0', fontSize: 14, fontWeight: 700, cursor: 'pointer', textAlign: 'center', textDecoration: 'none' }}>Book a setup call</a>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {FLAGS.SECURITY_GATE_SIGNED && (
        <p style={{ color: C.muted, fontSize: 12, textAlign: 'center' }}>
          Plans starting at $297/mo · Cancel any time · Secure payments via Stripe
        </p>
      )}
    </div>
  );
}
