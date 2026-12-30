// ForgePipeline AI — Sign-up Step 1: Email + Password
// Validates the invite token, collects email + password, creates Supabase auth user.
// Fix 2026-12-30: sign in immediately after account creation so the Supabase session
// cookie is set before the user reaches /dashboard — prevents middleware redirect loop.
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';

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

function inputStyle(disabled?: boolean): React.CSSProperties {
  return {
    width: '100%',
    background: disabled ? '#0D1016' : '#0B0D10',
    border: `1px solid ${C.border}`,
    borderRadius: 8,
    color: disabled ? C.muted : C.text,
    padding: '10px 14px',
    fontSize: 15,
    outline: 'none',
    boxSizing: 'border-box',
    cursor: disabled ? 'not-allowed' : 'text',
  };
}

function labelStyle(): React.CSSProperties {
  return { display: 'block', color: C.muted, fontSize: 13, marginBottom: 6, fontWeight: 500 };
}

interface TokenInfo {
  valid: boolean;
  email?: string | null;
  error?: string;
}

export default function SignupPage({ params }: { params: { token: string } }) {
  const router = useRouter();
  const { token } = params;

  const [tokenInfo, setTokenInfo] = useState<TokenInfo | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    // Validate token on mount
    fetch(`/api/signup/validate-token?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((data: TokenInfo) => {
        setTokenInfo(data);
        if (data.email) setEmail(data.email);
      })
      .catch(() => setTokenInfo({ valid: false, error: 'Could not validate link.' }));
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/signup/create-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, email, password }),
      });
      const data = await res.json() as { error?: string; ok?: boolean };
      if (!res.ok) {
        setError(data.error ?? 'Something went wrong. Please try again.');
        return;
      }
      // Sign the user in immediately so the Supabase session cookie is set.
      // The verify + setup + forwarding steps don't require auth, but the
      // final redirect to /dashboard will pass the middleware without a loop.
      const supabase = createClientComponentClient();
      await supabase.auth.signInWithPassword({ email, password });
      router.push(`/signup/${token}/verify`);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  // Loading state
  if (tokenInfo === null) {
    return (
      <div style={{ textAlign: 'center', color: C.muted, padding: '24px 0' }}>
        Checking your invitation link...
      </div>
    );
  }

  // Invalid token
  if (!tokenInfo.valid) {
    return (
      <div style={{ textAlign: 'center' }}>
        <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#1F1A1A', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <svg width={24} height={24} fill="none" stroke={C.error} strokeWidth={2} viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
          </svg>
        </div>
        <h2 style={{ color: C.text, fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Link Expired</h2>
        <p style={{ color: C.muted, fontSize: 15 }}>
          This link has expired or already been used. Contact your ForgePipeline account manager for a new invitation.
        </p>
      </div>
    );
  }

  return (
    <>
      <h1 style={{ color: C.text, fontSize: 22, fontWeight: 700, marginBottom: 4, marginTop: 0 }}>
        Create your account
      </h1>
      <p style={{ color: C.muted, fontSize: 14, marginBottom: 28, marginTop: 0 }}>
        Step 1 of 3 &mdash; Set up your login credentials
      </p>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <label style={labelStyle()}>Email address</label>
          {tokenInfo.email ? (
            <>
              <input
                type="email"
                value={email}
                readOnly
                disabled
                style={inputStyle(true)}
              />
              <p style={{ color: C.muted, fontSize: 12, marginTop: 4, marginBottom: 0 }}>
                Your email is pre-filled from your invitation.
              </p>
            </>
          ) : (
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@youragency.com"
              style={inputStyle()}
              autoComplete="email"
            />
          )}
        </div>

        <div>
          <label style={labelStyle()}>Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            placeholder="Minimum 8 characters"
            style={inputStyle()}
            autoComplete="new-password"
          />
        </div>

        <div>
          <label style={labelStyle()}>Confirm password</label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            placeholder="Re-enter your password"
            style={inputStyle()}
            autoComplete="new-password"
          />
        </div>

        {error && (
          <div style={{ background: '#1F1A1A', border: `1px solid ${C.error}`, borderRadius: 8, padding: '10px 14px', color: C.error, fontSize: 14 }}>
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          style={{
            background: C.copper,
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            padding: '12px 20px',
            fontSize: 15,
            fontWeight: 600,
            cursor: loading ? 'not-allowed' : 'pointer',
            opacity: loading ? 0.7 : 1,
            marginTop: 4,
          }}
        >
          {loading ? 'Creating account...' : 'Continue'}
        </button>
      </form>
    </>
  );
}
