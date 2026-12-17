// ForgePipeline AI — Founding Checkout Page
// /checkout/founding
//
// Standalone checkout page for the Founding Plan ($197/mo, locked 12 months).
// GATED: checkout is disabled in production until SECURITY_GATE_SIGNED = true.
// In production (live Stripe), shows "Book a call" CTA instead of payment form.
// In preview (test Stripe), shows full checkout for internal testing.
//
// TEST MODE: works against Vercel Preview deployment using test keys.
// (STRIPE_SECRET_KEY must be a sk_test_* key in the preview env)
'use client';

import { useState } from 'react';

// Flip to true once security gate is signed AND Trevor explicitly approves live checkout.
const CHECKOUT_ENABLED = process.env.NODE_ENV !== 'production';

const C = {
  bg: '#07111b',
  surface: '#0f1922',
  border: '#1E2229',
  copper: '#B87333',
  text: '#F9FAFB',
  muted: '#6B7280',
  green: '#10B981',
  amber: '#F59E0B',
  dark: '#0B0D10',
};

export default function FoundingCheckoutPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleCheckout() {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: 'founding',
          successUrl: `${window.location.origin}/dashboard?checkout=success&plan=founding`,
          cancelUrl: `${window.location.origin}/checkout/founding?checkout=cancelled`,
        }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error ?? 'Failed to start checkout. Please try again.');
        return;
      }
      window.location.href = data.url;
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: C.bg,
        color: C.text,
        fontFamily: 'Inter, system-ui, sans-serif',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px',
      }}
    >
      {/* Logo */}
      <div style={{ marginBottom: 32, textAlign: 'center' }}>
        <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>
          Forge<span style={{ color: C.copper }}>Pipeline</span>
          <sup style={{ fontSize: '0.55em', fontWeight: 700, opacity: 0.7, marginLeft: 2 }}>AI</sup>
        </span>
      </div>

      {/* Card */}
      <div
        style={{
          background: C.surface,
          border: `1px solid ${C.copper}40`,
          borderRadius: 20,
          padding: '36px 32px',
          maxWidth: 480,
          width: '100%',
          boxShadow: `0 0 40px ${C.copper}10`,
        }}
      >
        {/* Badge */}
        <div style={{ marginBottom: 20, display: 'flex', justifyContent: 'center' }}>
          <span
            style={{
              background: `${C.copper}18`,
              border: `1px solid ${C.copper}60`,
              color: C.copper,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              padding: '4px 14px',
              borderRadius: 20,
            }}
          >
            Founding Member Rate
          </span>
        </div>

        {/* Headline */}
        <h1
          style={{
            fontSize: 28,
            fontWeight: 800,
            textAlign: 'center',
            margin: '0 0 8px',
            lineHeight: 1.2,
          }}
        >
          Lock In $197/mo Forever
        </h1>
        <p style={{ color: C.muted, textAlign: 'center', margin: '0 0 28px', fontSize: 15, lineHeight: 1.5 }}>
          Rate locked for 12 months from go-live. Converts to Starter ($297/mo) after.<br />
          Card collected now — billing starts at your go-live date.
        </p>

        {/* Price */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            gap: 4,
            marginBottom: 28,
          }}
        >
          <span style={{ fontSize: 56, fontWeight: 900, lineHeight: 1 }}>$197</span>
          <span style={{ color: C.muted, fontSize: 16, marginBottom: 8 }}>/mo</span>
        </div>

        {/* Features */}
        <ul
          style={{
            listStyle: 'none',
            padding: 0,
            margin: '0 0 32px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          {[
            'Tara AI call answering — 500 min/mo included',
            'Live call transcripts & lead capture',
            'Overage billed at $0.25/min',
            '14-day free trial from go-live',
            'Rate locked for 12 months',
            'Priority setup support',
          ].map((f) => (
            <li
              key={f}
              style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 14, color: '#D1D5DB' }}
            >
              <span style={{ color: C.green, flexShrink: 0, fontWeight: 700 }}>✓</span>
              {f}
            </li>
          ))}
        </ul>

        {/* CTA */}
        {error && (
          <div
            style={{
              background: '#7F1D1D',
              border: '1px solid #EF4444',
              borderRadius: 10,
              padding: '10px 14px',
              color: '#FCA5A5',
              fontSize: 13,
              marginBottom: 16,
            }}
          >
            {error}
          </div>
        )}

        {CHECKOUT_ENABLED ? (
          <button
            onClick={() => void handleCheckout()}
            disabled={loading}
            style={{
              width: '100%',
              background: C.copper,
              color: C.dark,
              border: 'none',
              borderRadius: 12,
              padding: '16px 0',
              fontSize: 16,
              fontWeight: 800,
              cursor: loading ? 'wait' : 'pointer',
              opacity: loading ? 0.75 : 1,
              transition: 'opacity 0.15s',
            }}
          >
            {loading ? 'Redirecting to checkout…' : 'Claim Founding Rate →'}
          </button>
        ) : (
          <a
            href="https://cal.com/trevorgreen/30min"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'block',
              width: '100%',
              background: C.copper,
              color: C.dark,
              borderRadius: 12,
              padding: '16px 0',
              fontSize: 16,
              fontWeight: 800,
              textDecoration: 'none',
              textAlign: 'center',
              cursor: 'pointer',
            }}
          >
            Book a Setup Call →
          </a>
        )}

        {/* Fine print */}
        <p style={{ color: C.muted, fontSize: 12, textAlign: 'center', margin: '16px 0 0', lineHeight: 1.6 }}>
          Secure checkout via Stripe · Cancel any time ·{' '}
          <a href="/privacy-policy" style={{ color: C.muted }}>Privacy Policy</a>
        </p>
      </div>

      {/* Trust footer */}
      <p style={{ color: C.muted, fontSize: 12, marginTop: 24, textAlign: 'center' }}>
        Questions? Call Tara at{' '}
        <a href="tel:+14709343444" style={{ color: C.copper }}>
          (470) 934-3444
        </a>
      </p>
    </div>
  );
}
