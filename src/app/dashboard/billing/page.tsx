// ForgePipeline AI — Billing Page
'use client';

import { useEffect, useState } from 'react';

type Plan = 'starter' | 'pro' | 'agency';

interface OrgBilling {
  plan: Plan | null;
  planStatus: string | null;
  stripeCustomerId: string | null;
}

const PLANS: { id: Plan; name: string; price: number; tagline: string; features: string[] }[] = [
  {
    id: 'starter',
    name: 'Starter',
    price: 297,
    tagline: 'Perfect for single-location businesses',
    features: [
      'AI missed-call text-back (unlimited)',
      'AI SMS conversation replies',
      '1 business location',
      'Up to 500 contacts',
      'Lead pipeline dashboard',
      'Basic analytics',
      'Email support',
    ],
  },
  {
    id: 'pro',
    name: 'Growth',
    price: 597,
    tagline: 'Best for growing operations',
    features: [
      'Everything in Starter',
      'Up to 3 business locations',
      'Up to 2,000 contacts',
      'GoHighLevel integration',
      'Custom AI persona',
      'Automated follow-up sequences',
      'Advanced analytics & reports',
      'Priority support',
    ],
  },
  {
    id: 'agency',
    name: 'Professional',
    price: 997,
    tagline: 'Unlimited scale + white-label',
    features: [
      'Everything in Growth',
      'Unlimited locations',
      'Unlimited contacts',
      'White-label ready',
      'Sub-account management',
      'API access',
      'Custom integrations',
      'Dedicated account manager',
    ],
  },
];

export default function BillingPage() {
  const [billing, setBilling] = useState<OrgBilling | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionPlan, setActionPlan] = useState<Plan | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/dashboard/metrics')
      .then((r) => {
        if (r.status === 401) {
          window.location.href = '/auth/login?callbackUrl=/dashboard/billing';
          return null;
        }
        return r.json();
      })
      .then((data) => {
        if (data) {
          setBilling({
            plan: data.billing?.plan ?? null,
            planStatus: data.billing?.planStatus ?? null,
            stripeCustomerId: data.billing?.stripeCustomerId ?? null,
          });
        }
      })
      .catch(() => setBilling({ plan: null, planStatus: null, stripeCustomerId: null }))
      .finally(() => setLoading(false));
  }, []);

  async function handleUpgrade(plan: Plan) {
    setActionPlan(plan);
    setError(null);
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, couponId: plan === 'starter' ? 'GATE2-TEST-100' : undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to start checkout. Please try again.');
        return;
      }
      window.location.href = data.url;
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setActionPlan(null);
    }
  }

  async function handlePortal() {
    setPortalLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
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

  const currentPlan = billing?.plan;
  const isActive = billing?.planStatus === 'active' || billing?.planStatus === 'trialing';

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '32px 24px' }}>
      <div style={{ marginBottom: 32 }}>
        <p style={{ color: 'var(--copper, #B87333)', fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>
          Billing &amp; Plans
        </p>
        <h1 style={{ fontSize: 28, fontWeight: 700, color: '#fff', marginBottom: 8 }}>
          Your Subscription
        </h1>
        <p style={{ color: '#94a3b8', fontSize: 14 }}>
          {loading
            ? 'Loading billing status…'
            : currentPlan && isActive
            ? `You are on the ${currentPlan.charAt(0).toUpperCase() + currentPlan.slice(1)} plan${billing?.planStatus === 'trialing' ? ' (trial)' : ''}.`
            : 'No active subscription. Choose a plan below to get started.'}
        </p>
      </div>

      {error && (
        <div style={{ background: '#7f1d1d', border: '1px solid #ef4444', borderRadius: 8, padding: '12px 16px', color: '#fca5a5', fontSize: 14, marginBottom: 24 }}>
          {error}
        </div>
      )}

      {/* Manage existing subscription */}
      {billing?.stripeCustomerId && (
        <div style={{ marginBottom: 32 }}>
          <button
            onClick={handlePortal}
            disabled={portalLoading}
            style={{
              background: 'transparent',
              border: '1px solid var(--copper, #B87333)',
              color: 'var(--copper, #B87333)',
              borderRadius: 8,
              padding: '10px 20px',
              fontSize: 14,
              fontWeight: 600,
              cursor: portalLoading ? 'not-allowed' : 'pointer',
              opacity: portalLoading ? 0.6 : 1,
            }}
          >
            {portalLoading ? 'Opening…' : 'Manage Billing & Invoices →'}
          </button>
        </div>
      )}

      {/* Plan cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20 }}>
        {PLANS.map((plan) => {
          const isCurrent = currentPlan === plan.id && isActive;
          const isLoading = actionPlan === plan.id;
          return (
            <div
              key={plan.id}
              style={{
                background: '#0f172a',
                border: `1px solid ${isCurrent ? 'var(--copper, #B87333)' : '#1e293b'}`,
                borderRadius: 12,
                padding: 24,
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
                position: 'relative',
              }}
            >
              {isCurrent && (
                <span style={{
                  position: 'absolute', top: -12, left: 20,
                  background: 'var(--copper, #B87333)', color: '#0B1321',
                  fontSize: 11, fontWeight: 700, letterSpacing: '0.07em',
                  padding: '3px 10px', borderRadius: 20, textTransform: 'uppercase',
                }}>
                  Current Plan
                </span>
              )}
              <div>
                <h2 style={{ fontSize: 20, fontWeight: 700, color: '#fff', marginBottom: 4 }}>{plan.name}</h2>
                <p style={{ color: '#94a3b8', fontSize: 13 }}>{plan.tagline}</p>
              </div>
              <div>
                <span style={{ fontSize: 36, fontWeight: 800, color: '#fff' }}>${plan.price}</span>
                <span style={{ color: '#64748b', fontSize: 14 }}>/mo</span>
              </div>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {plan.features.map((f) => (
                  <li key={f} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, color: '#cbd5e1' }}>
                    <span style={{ color: '#22c55e', marginTop: 1, flexShrink: 0 }}>✓</span>
                    {f}
                  </li>
                ))}
              </ul>
              <button
                onClick={() => handleUpgrade(plan.id)}
                disabled={isCurrent || isLoading || loading}
                style={{
                  marginTop: 'auto',
                  background: isCurrent ? '#1e293b' : 'var(--copper, #B87333)',
                  color: isCurrent ? '#64748b' : '#0B1321',
                  border: 'none',
                  borderRadius: 8,
                  padding: '12px 0',
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: isCurrent || isLoading || loading ? 'not-allowed' : 'pointer',
                  opacity: isLoading ? 0.7 : 1,
                  transition: 'opacity 0.15s',
                }}
              >
                {isLoading ? 'Redirecting…' : isCurrent ? 'Current Plan' : 'Upgrade to ' + plan.name}
              </button>
            </div>
          );
        })}
      </div>

      <p style={{ marginTop: 24, color: '#475569', fontSize: 12, textAlign: 'center' }}>
        14-day free trial on all plans · Cancel any time · Powered by Stripe
      </p>
    </div>
  );
}
