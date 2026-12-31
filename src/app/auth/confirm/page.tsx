'use client';
// /auth/confirm — Scanner-safe click-through for password recovery.
// Link scanners pre-load URLs and burn one-time codes.
// This page does NOT call verifyOtp on load — only when the user clicks "Continue".
// Email template must use: /auth/confirm?token_hash={{ .TokenHash }}&type=recovery
//
// Flow:
//   Email link → this page (token_hash in URL, page just shows button)
//   User clicks "Continue" → verifyOtp burns token → /auth/reset-password to set password → /dashboard
//   Backup: 6-digit {{ .Token }} code, user can enter it manually here too.

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import { Suspense } from 'react';

function ConfirmInner() {
  const router = useRouter();
  const params = useSearchParams();
  const supabase = createClientComponentClient();

  const tokenHash = params.get('token_hash') ?? '';
  const pkceCode = params.get('code') ?? '';  // PKCE flow from built-in Supabase email
  const type = (params.get('type') as 'recovery' | 'signup' | 'invite') ?? 'recovery';
  const hasToken = !!(tokenHash || pkceCode);

  const [mode, setMode] = useState<'button' | 'code' | 'verifying' | 'error'>('button');
  const [manualCode, setManualCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // If no token at all, redirect to portal login
  useEffect(() => {
    if (!hasToken && mode === 'button') {
      router.replace('/portal/login');
    }
  }, [hasToken, mode, router]);

  const verify = useCallback(async () => {
    setMode('verifying');
    setErrorMsg('');
    try {
      let error: { message: string } | null = null;

      if (pkceCode) {
        // PKCE flow: exchange the auth code for a session (only on button click, not on load)
        const result = await supabase.auth.exchangeCodeForSession(pkceCode);
        error = result.error;
      } else if (tokenHash) {
        // token_hash flow (custom email template with scanner-safe link)
        const result = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
        error = result.error;
      } else if (manualCode.length >= 6) {
        // Manual 6-digit backup code — use token_hash if we have it
        const result = tokenHash
          ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
          : await supabase.auth.verifyOtp({ token: manualCode, type, email: '' });
        error = result.error;
      }

      if (error) throw new Error(error.message);
      router.push('/auth/reset-password');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'The link has expired or already been used.';
      setErrorMsg(msg.includes('expired') || msg.includes('invalid') || msg.includes('consumed')
        ? 'This link has expired or was already used. Request a new one from the sign-in page.'
        : msg);
      setMode('error');
    }
  }, [supabase, type, tokenHash, pkceCode, manualCode, router]);

  const handleContinue = () => verify();

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (manualCode.length < 6) return;
    await verify();
  };

  return (
    <div style={styles.root}>
      <svg style={styles.engraving} viewBox="0 0 1300 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
        {Array.from({ length: 24 }, (_, i) => {
          const y = 220 + i * 10;
          return <path key={i} d={`M-200 ${y} C100 ${y - 25} 130 ${y + 240} 390 ${y + 60} S700 ${y - 70} 1500 ${y + 60}`} />;
        })}
      </svg>

      <header style={styles.header}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/fp-logo.webp" style={styles.logo} alt="ForgePipeline AI" />
      </header>

      <main style={styles.main}>
        {mode === 'button' && (
          <>
            <div style={styles.iconWrap}>
              <svg viewBox="0 0 24 24" style={styles.icon}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            </div>
            <h1 style={styles.h1}>Confirm your identity</h1>
            <p style={styles.p}>Tap the button to open your password reset form. This keeps the link secure from email scanners.</p>
            <button style={styles.primary} onClick={handleContinue}>
              Continue to reset password
              <svg viewBox="0 0 24 24" style={styles.arrow}><path d="M4 12h16M14 6l6 6-6 6"/></svg>
            </button>
            <button style={styles.secondaryBtn} onClick={() => setMode('code')}>
              Enter 6-digit code instead
            </button>
          </>
        )}

        {mode === 'code' && (
          <>
            <h1 style={styles.h1}>Enter your code</h1>
            <p style={styles.p}>Use the 6-digit code from the bottom of the reset email.</p>
            <form onSubmit={handleCodeSubmit}>
              <label style={styles.label}>6-DIGIT CODE</label>
              <div style={styles.fieldWrap}>
                <input
                  style={styles.input}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={manualCode}
                  onChange={e => setManualCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  autoFocus
                  required
                />
              </div>
              <button
                style={{ ...styles.primary, opacity: manualCode.length === 6 ? 1 : 0.4 }}
                type="submit"
                disabled={manualCode.length !== 6}
              >
                Verify code
              </button>
            </form>
            <button style={styles.secondaryBtn} onClick={() => setMode('button')}>
              Use the link button instead
            </button>
          </>
        )}

        {mode === 'verifying' && (
          <>
            <h1 style={styles.h1}>Verifying…</h1>
            <p style={styles.p}>One moment.</p>
          </>
        )}

        {mode === 'error' && (
          <>
            <h1 style={styles.h1}>Link expired</h1>
            <p style={{ ...styles.p, color: '#f87171' }}>{errorMsg}</p>
            <a href="/portal/login" style={styles.primary as React.CSSProperties}>
              Back to sign in
            </a>
          </>
        )}
      </main>

      <p style={styles.support}>
        Need help? <a href="https://cal.com/trevorgreen/30min" target="_blank" rel="noopener" style={styles.supportLink}>Talk to Trevor</a>
      </p>
    </div>
  );
}

const styles = {
  root: {
    margin: 0,
    minHeight: '100svh',
    background: '#000',
    color: '#f6f4f0',
    font: '15px/1.5 system-ui, sans-serif',
    display: 'flex',
    flexDirection: 'column' as const,
    position: 'relative' as const,
    isolation: 'isolate' as const,
  },
  engraving: {
    position: 'fixed' as const,
    inset: 0,
    width: '100%',
    height: '100%',
    zIndex: -1,
    stroke: '#fff',
    opacity: 0.045,
    strokeWidth: 0.65,
    fill: 'none',
    pointerEvents: 'none' as const,
  },
  header: {
    height: 140,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  logo: { width: 100, height: 100, objectFit: 'contain' as const, mixBlendMode: 'screen' as const },
  main: {
    margin: '0 auto',
    background: 'linear-gradient(145deg,#1a1a1d,#111113)',
    border: '1px solid rgba(255,255,255,.12)',
    borderRadius: 24,
    width: 'calc(100% - 32px)',
    padding: '28px 22px 26px',
    maxWidth: 408,
  },
  iconWrap: {
    width: 56, height: 56,
    display: 'grid', placeItems: 'center' as const,
    borderRadius: 16,
    border: '1px solid rgba(255,255,255,.18)',
    background: 'linear-gradient(130deg,#363638,#161618)',
    marginBottom: 20,
  },
  icon: { width: 26, height: 26, stroke: '#d49a69', fill: 'none', strokeWidth: 1.5 },
  h1: { fontSize: 24, fontWeight: 450, letterSpacing: '-0.8px', margin: '0 0 10px' },
  p: { color: '#98989e', fontSize: 14, margin: '0 0 24px' },
  primary: {
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
    background: '#d49a69', color: '#160e08',
    border: '1px solid #d49a69', borderRadius: 28,
    minHeight: 54, width: '100%',
    fontWeight: 550, fontSize: 15,
    cursor: 'pointer', textDecoration: 'none',
    marginBottom: 12,
  },
  arrow: { width: 18, height: 18, stroke: 'currentColor', fill: 'none', strokeWidth: 1.8 },
  secondaryBtn: {
    display: 'block', width: '100%', textAlign: 'center' as const,
    background: 'none', border: 'none',
    color: '#8e8e93', fontSize: 13, minHeight: 44,
    cursor: 'pointer',
  },
  label: { display: 'block', fontSize: 10, letterSpacing: '1.4px', color: '#b5b3b2', margin: '0 0 8px' },
  fieldWrap: {
    display: 'flex', alignItems: 'center',
    background: '#1c1c1e', border: '1px solid rgba(255,255,255,.12)',
    borderRadius: 14, padding: '0 15px', minHeight: 56, marginBottom: 20,
  },
  input: {
    background: 'none', color: '#f6f4f0', border: 0,
    padding: '16px 0', width: '100%', outline: 0,
    fontSize: 24, letterSpacing: '0.3em', textAlign: 'center' as const,
  },
  support: { textAlign: 'center' as const, color: '#8e8e93', fontSize: 12, margin: '20px 0 30px' },
  supportLink: { color: '#d49a69', textDecoration: 'none' },
} as const;

export default function ConfirmPage() {
  return (
    <Suspense fallback={null}>
      <ConfirmInner />
    </Suspense>
  );
}
