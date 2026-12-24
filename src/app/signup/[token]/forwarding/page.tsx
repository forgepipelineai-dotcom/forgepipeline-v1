// ForgePipeline AI — Sign-up: Forwarding Setup
// Shows carrier-specific call forwarding instructions. No live status indicator.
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
  error: '#EF4444',
};

const TARA_NUMBER = '+14709703015';
const TARA_DISPLAY = '+1 (470) 970-3015';

type Carrier = 'AT&T' | 'Verizon' | 'T-Mobile' | 'Other' | 'VoIP/Office' | null;

function isAndroid(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent);
}

function ForwardCode({ carrier }: { carrier: Carrier }) {
  const [copied, setCopied] = useState(false);
  const android = isAndroid();

  if (!carrier) return null;

  if (carrier === 'AT&T') {
    const code = `*61*${TARA_NUMBER}#`;

    function handleCopy() {
      navigator.clipboard.writeText(code).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ background: '#0B0D10', border: `1px solid ${C.border}`, borderRadius: 8, padding: '14px 16px' }}>
          <p style={{ color: C.muted, fontSize: 12, marginBottom: 8, marginTop: 0 }}>Forward on no answer (AT&amp;T)</p>
          <p style={{ color: C.text, fontFamily: 'monospace', fontSize: 20, letterSpacing: '0.05em', margin: 0 }}>{code}</p>
        </div>

        {android ? (
          <a
            href={`tel:${code}`}
            style={{
              display: 'block',
              background: C.copper,
              color: '#fff',
              borderRadius: 8,
              padding: '12px 20px',
              fontSize: 15,
              fontWeight: 600,
              textAlign: 'center',
              textDecoration: 'none',
            }}
          >
            Dial forwarding code
          </a>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button
              onClick={handleCopy}
              style={{
                background: C.copper,
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                padding: '12px 20px',
                fontSize: 15,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {copied ? 'Copied!' : 'Copy code'}
            </button>
            <a
              href="tel:"
              style={{
                display: 'block',
                background: 'transparent',
                border: `1px solid ${C.border}`,
                color: C.text,
                borderRadius: 8,
                padding: '12px 20px',
                fontSize: 15,
                fontWeight: 600,
                textAlign: 'center',
                textDecoration: 'none',
              }}
            >
              Open Phone app
            </a>
            <div style={{ background: '#0B0D10', border: `1px solid ${C.border}`, borderRadius: 8, padding: '14px 16px' }}>
              <p style={{ color: C.muted, fontSize: 13, margin: 0, lineHeight: 1.6 }}>
                1. Paste the code into the dialer.<br />
                2. Press Call.<br />
                3. Listen for the confirmation tone.
              </p>
            </div>
          </div>
        )}

        {/* How to turn it off */}
        <div style={{ border: `1px solid ${C.border}`, borderRadius: 8, padding: '14px 16px' }}>
          <p style={{ color: C.muted, fontSize: 13, fontWeight: 600, marginBottom: 6, marginTop: 0 }}>
            How to turn it off
          </p>
          <p style={{ color: C.muted, fontSize: 13, margin: 0 }}>
            Dial <code style={{ color: C.text, fontFamily: 'monospace' }}>#61#</code> and press Call.
          </p>
        </div>
      </div>
    );
  }

  if (carrier === 'Verizon' || carrier === 'T-Mobile' || carrier === 'Other') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ background: '#0B0D10', border: `1px solid ${C.border}`, borderRadius: 8, padding: '14px 16px' }}>
          <p style={{ color: C.text, fontSize: 15, lineHeight: 1.6, margin: 0 }}>
            We&apos;ll set this up together on your 20-minute setup call.
            Your account manager will walk you through enabling call forwarding on your line.
          </p>
        </div>

        {/* How to turn it off */}
        <div style={{ border: `1px solid ${C.border}`, borderRadius: 8, padding: '14px 16px' }}>
          <p style={{ color: C.muted, fontSize: 13, fontWeight: 600, marginBottom: 6, marginTop: 0 }}>
            How to turn it off (when configured)
          </p>
          <p style={{ color: C.muted, fontSize: 13, margin: 0 }}>
            Dial <code style={{ color: C.text, fontFamily: 'monospace' }}>*73</code> and press Call.
          </p>
        </div>
      </div>
    );
  }

  if (carrier === 'VoIP/Office') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ background: '#0B0D10', border: `1px solid ${C.border}`, borderRadius: 8, padding: '14px 16px' }}>
          <p style={{ color: C.muted, fontSize: 12, marginBottom: 8, marginTop: 0 }}>VoIP / Office Phone System</p>
          <ol style={{ color: C.text, fontSize: 14, lineHeight: 1.7, margin: 0, paddingLeft: 20 }}>
            <li>Log into your VoIP admin portal.</li>
            <li>Go to <strong>Call Handling</strong> &rarr; <strong>Forward unanswered calls to:</strong></li>
            <li>Enter: <code style={{ fontFamily: 'monospace', color: C.copper }}>{TARA_DISPLAY}</code></li>
            <li>Set ring timeout to <strong>20&ndash;25 seconds</strong>.</li>
          </ol>
        </div>

        {/* How to turn it off */}
        <div style={{ border: `1px solid ${C.border}`, borderRadius: 8, padding: '14px 16px' }}>
          <p style={{ color: C.muted, fontSize: 13, fontWeight: 600, marginBottom: 6, marginTop: 0 }}>
            How to turn it off
          </p>
          <p style={{ color: C.muted, fontSize: 13, margin: 0 }}>
            Reverse the same VoIP setting: remove or disable the forward-unanswered rule.
          </p>
        </div>
      </div>
    );
  }

  return null;
}

export default function ForwardingPage({ params }: { params: { token: string } }) {
  const router = useRouter();
  const { token } = params;
  const [carrier, setCarrier] = useState<Carrier>(null);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);

  useEffect(() => {
    // Fetch carrier from setup data
    fetch(`/api/signup/setup-info?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((d: { carrier?: string }) => {
        setCarrier((d.carrier as Carrier) ?? null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [token]);

  async function handleAdvance(tested: boolean) {
    setAdvancing(true);
    if (tested) {
      await fetch('/api/signup/mark-forwarding-tested', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      }).catch(() => {});
    }
    router.push('/dashboard/calls');
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', color: C.muted, padding: '24px 0' }}>
        Loading your setup...
      </div>
    );
  }

  return (
    <>
      <h1 style={{ color: C.text, fontSize: 22, fontWeight: 700, marginBottom: 4, marginTop: 0 }}>
        Set up call forwarding
      </h1>
      <p style={{ color: C.muted, fontSize: 14, marginBottom: 24, marginTop: 0 }}>
        Forward your business line to Tara so she can answer calls when you&apos;re unavailable.
        Tara&apos;s number: <strong style={{ color: C.text }}>{TARA_DISPLAY}</strong>
      </p>

      <div style={{ marginBottom: 28 }}>
        <ForwardCode carrier={carrier} />
      </div>

      {/* Test it section */}
      <div style={{ background: '#0B0D10', border: `1px solid ${C.border}`, borderRadius: 8, padding: '16px', marginBottom: 20 }}>
        <p style={{ color: C.text, fontSize: 14, fontWeight: 600, marginBottom: 8, marginTop: 0 }}>
          Test it
        </p>
        <p style={{ color: C.muted, fontSize: 13, marginBottom: 16, marginTop: 0, lineHeight: 1.6 }}>
          Finished? Call your business line from another phone, let it ring. Come back here when done.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            onClick={() => handleAdvance(true)}
            disabled={advancing}
            style={{
              background: C.green,
              color: '#fff',
              border: 'none',
              borderRadius: 8,
              padding: '10px 18px',
              fontSize: 14,
              fontWeight: 600,
              cursor: advancing ? 'not-allowed' : 'pointer',
              opacity: advancing ? 0.7 : 1,
            }}
          >
            Tara answered my test call
          </button>
          <button
            onClick={() => handleAdvance(false)}
            disabled={advancing}
            style={{
              background: 'transparent',
              color: C.muted,
              border: `1px solid ${C.border}`,
              borderRadius: 8,
              padding: '10px 18px',
              fontSize: 14,
              fontWeight: 600,
              cursor: advancing ? 'not-allowed' : 'pointer',
            }}
          >
            Skip for now
          </button>
        </div>
      </div>
    </>
  );
}
