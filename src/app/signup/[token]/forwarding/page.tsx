// ForgePipeline AI — Sign-up: Last step
// Fix 2026-12-30: Tara's dedicated number is not assigned at sign-up time.
// Forwarding instructions are intentionally hidden — the org's line is provisioned
// on the go-live call with Trevor, not during self-serve sign-up.
// Shows a "Not live yet" status badge and a "what happens next" card.
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

const C = {
  bg: '#0B0D10',
  surface: '#13161C',
  border: '#1E2229',
  copper: '#B87333',
  text: '#F9FAFB',
  muted: '#6B7280',
  green: '#10B981',
  amber: '#B87333',
  error: '#EF4444',
};

type Carrier = 'AT&T' | 'Verizon' | 'T-Mobile' | 'Other' | 'VoIP/Office' | null;

export default function ForwardingPage({ params }: { params: { token: string } }) {
  const router = useRouter();
  const { token } = params;
  // Carrier is fetched so we can display it in the info card.
  // Forwarding code is intentionally NOT shown here — the org's dedicated
  // Tara number hasn't been provisioned yet. That happens on the go-live call.
  const [carrier, setCarrier] = useState<Carrier>(null);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);

  useEffect(() => {
    fetch(`/api/signup/setup-info?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((d: { carrier?: string }) => {
        setCarrier((d.carrier as Carrier) ?? null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [token]);

  function handleGoToDashboard() {
    setAdvancing(true);
    router.push('/dashboard/calls');
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', color: C.muted, padding: '24px 0' }}>
        Loading your setup…
      </div>
    );
  }

  return (
    <>
      <h1 style={{ color: C.text, fontSize: 22, fontWeight: 700, marginBottom: 4, marginTop: 0 }}>
        You&rsquo;re all set
      </h1>
      <p style={{ color: C.muted, fontSize: 14, marginBottom: 24, marginTop: 0 }}>
        Your account is created and your information is saved.
      </p>

      {/* Not live yet status card */}
      <div style={{
        background: '#0B0D10',
        border: `1px solid ${C.border}`,
        borderRadius: 8,
        padding: '20px',
        marginBottom: 20,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '3px 10px',
            borderRadius: 12,
            background: '#451A03',
            border: `1px solid ${C.amber}`,
            fontSize: 12,
            fontWeight: 600,
            color: C.amber,
          }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: C.amber, display: 'inline-block' }} />
            Not live yet
          </span>
        </div>
        <p style={{ color: C.text, fontSize: 15, fontWeight: 600, margin: '0 0 8px' }}>
          Tara isn&rsquo;t answering your calls yet
        </p>
        <p style={{ color: C.muted, fontSize: 14, margin: 0, lineHeight: 1.6 }}>
          Your dedicated Tara line hasn&rsquo;t been assigned yet. We&rsquo;ll do a quick 20-minute call
          to activate Tara on your number and walk through call forwarding together.
          {carrier && (
            <span> We&rsquo;ve noted your carrier ({carrier}) so we&rsquo;re ready to go.</span>
          )}
        </p>
      </div>

      {/* What's next */}
      <div style={{
        background: '#0B0D10',
        border: `1px solid ${C.border}`,
        borderRadius: 8,
        padding: '16px 20px',
        marginBottom: 24,
      }}>
        <p style={{ color: C.muted, fontSize: 13, fontWeight: 600, margin: '0 0 10px', textTransform: 'uppercase' as const, letterSpacing: '0.05em' }}>
          What happens next
        </p>
        <ol style={{ color: C.muted, fontSize: 14, lineHeight: 1.8, margin: 0, paddingLeft: 20 }}>
          <li>Log in and explore your dashboard</li>
          <li>Trevor will reach out to schedule your go-live call (20 min)</li>
          <li>On the call: your line is activated and Tara starts answering</li>
          <li>Your 14-day trial clock starts the moment Tara goes live</li>
        </ol>
      </div>

      <button
        onClick={handleGoToDashboard}
        disabled={advancing}
        style={{
          background: C.copper,
          color: '#fff',
          border: 'none',
          borderRadius: 8,
          padding: '12px 24px',
          fontSize: 15,
          fontWeight: 600,
          cursor: advancing ? 'not-allowed' : 'pointer',
          opacity: advancing ? 0.7 : 1,
          width: '100%',
        }}
      >
        {advancing ? 'Loading dashboard…' : 'Go to my dashboard'}
      </button>
    </>
  );
}
