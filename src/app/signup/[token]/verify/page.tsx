// ForgePipeline AI — Sign-up Step 2: Email Verification
// 6-digit code sent via Resend. 10-min TTL. Resend button (60s cooldown).
'use client';

import { useState, useEffect, useRef } from 'react';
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

function inputStyle(): React.CSSProperties {
  return {
    width: '100%',
    background: '#0B0D10',
    border: `1px solid ${C.border}`,
    borderRadius: 8,
    color: C.text,
    padding: '10px 14px',
    fontSize: 20,
    outline: 'none',
    boxSizing: 'border-box',
    textAlign: 'center',
    letterSpacing: '0.3em',
    fontFamily: 'monospace',
  };
}

const COOLDOWN_SECS = 60;

export default function VerifyPage({ params }: { params: { token: string } }) {
  const router = useRouter();
  const { token } = params;

  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [codeSent, setCodeSent] = useState(false);
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Send code on mount
  useEffect(() => {
    sendCode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function startCooldown() {
    setCooldown(COOLDOWN_SECS);
    cooldownRef.current = setInterval(() => {
      setCooldown((c) => {
        if (c <= 1) {
          if (cooldownRef.current) clearInterval(cooldownRef.current);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  }

  async function sendCode() {
    setSending(true);
    setError('');
    try {
      const res = await fetch('/api/signup/send-verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = await res.json() as { error?: string; ok?: boolean };
      if (!res.ok) {
        setError(data.error ?? 'Could not send code.');
        return;
      }
      setCodeSent(true);
      startCooldown();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSending(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (code.length !== 6) {
      setError('Please enter the 6-digit code.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/signup/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, code }),
      });
      const data = await res.json() as { error?: string; ok?: boolean };
      if (!res.ok) {
        setError(data.error ?? 'Invalid or expired code.');
        return;
      }
      router.push(`/signup/${token}/setup`);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <h1 style={{ color: C.text, fontSize: 22, fontWeight: 700, marginBottom: 4, marginTop: 0 }}>
        Verify your email
      </h1>
      <p style={{ color: C.muted, fontSize: 14, marginBottom: 28, marginTop: 0 }}>
        Step 2 of 3 &mdash; We sent a 6-digit code to your email address. It expires in 10 minutes.
      </p>

      {codeSent && (
        <div style={{ background: '#0D1A13', border: `1px solid ${C.green}`, borderRadius: 8, padding: '10px 14px', color: C.green, fontSize: 14, marginBottom: 20 }}>
          Code sent. Check your inbox (and spam folder).
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <label style={{ display: 'block', color: C.muted, fontSize: 13, marginBottom: 6, fontWeight: 500 }}>
            6-digit verification code
          </label>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
            placeholder="000000"
            style={inputStyle()}
            autoComplete="one-time-code"
            autoFocus
          />
        </div>

        {error && (
          <div style={{ background: '#1F1A1A', border: `1px solid ${C.error}`, borderRadius: 8, padding: '10px 14px', color: C.error, fontSize: 14 }}>
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || code.length !== 6}
          style={{
            background: C.copper,
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            padding: '12px 20px',
            fontSize: 15,
            fontWeight: 600,
            cursor: (loading || code.length !== 6) ? 'not-allowed' : 'pointer',
            opacity: (loading || code.length !== 6) ? 0.7 : 1,
          }}
        >
          {loading ? 'Verifying...' : 'Verify and continue'}
        </button>

        <div style={{ textAlign: 'center' }}>
          <button
            type="button"
            onClick={sendCode}
            disabled={sending || cooldown > 0}
            style={{
              background: 'none',
              border: 'none',
              color: cooldown > 0 ? C.muted : C.copper,
              fontSize: 14,
              cursor: (sending || cooldown > 0) ? 'not-allowed' : 'pointer',
              padding: 0,
            }}
          >
            {sending ? 'Sending...' : cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
          </button>
        </div>
      </form>
    </>
  );
}
