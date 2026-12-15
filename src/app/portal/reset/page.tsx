'use client';
// /portal/reset — Set new password after recovery token verified via /auth/confirm.
// V3.2.1 styling. User arrives here with active Supabase session (token already verified).

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';

export default function PortalResetPage() {
  const router = useRouter();
  const supabase = createClientComponentClient();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setErrorMsg('Passwords do not match.');
      setStatus('error');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      setStatus('error');
      return;
    }
    setStatus('loading');
    setErrorMsg('');
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setErrorMsg(error.message);
      setStatus('error');
    } else {
      setStatus('success');
      setTimeout(() => router.push('/portal'), 2000);
    }
  }, [password, confirm, supabase, router]);

  return (
    <div style={s.root}>
      <svg style={s.engraving} viewBox="0 0 1300 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
        {Array.from({ length: 24 }, (_, i) => {
          const y = 220 + i * 10;
          return <path key={i} d={`M-200 ${y} C100 ${y - 25} 130 ${y + 240} 390 ${y + 60} S700 ${y - 70} 1500 ${y + 60}`} />;
        })}
      </svg>

      <header style={s.header}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/fp-logo.webp" style={s.logo} alt="ForgePipeline AI" />
      </header>

      <main style={s.main}>
        {status === 'success' ? (
          <>
            <div style={s.iconWrap}>
              <svg viewBox="0 0 24 24" style={s.icon}><path d="M20 6L9 17l-5-5"/></svg>
            </div>
            <h1 style={s.h1}>Password updated</h1>
            <p style={s.p}>Taking you to your portal…</p>
          </>
        ) : (
          <>
            <h1 style={s.h1}>Set new password</h1>
            <p style={s.p}>Choose a strong password for your ForgePipeline account.</p>
            <form onSubmit={handleSubmit}>
              <label style={s.label}>NEW PASSWORD</label>
              <div style={s.fieldWrap}>
                <input
                  style={s.input}
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Min. 8 characters"
                  autoFocus
                  required
                  minLength={8}
                />
                <button type="button" style={s.fieldBtn} onClick={() => setShowPw(v => !v)} aria-label={showPw ? 'Hide' : 'Show'}>
                  <svg viewBox="0 0 24 24" style={s.fieldBtnIcon}>
                    {showPw
                      ? <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></>
                      : <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>
                    }
                  </svg>
                </button>
              </div>

              <label style={s.label}>CONFIRM PASSWORD</label>
              <div style={s.fieldWrap}>
                <input
                  style={s.input}
                  type={showPw ? 'text' : 'password'}
                  value={confirm}
                  onChange={e => setConfirm(e.target.value)}
                  placeholder="Re-enter password"
                  required
                  minLength={8}
                />
              </div>

              {(status === 'error') && (
                <p style={s.errorP}>{errorMsg}</p>
              )}

              <button
                style={{
                  ...s.primary,
                  opacity: password.length >= 8 && status !== 'loading' ? 1 : 0.4,
                  cursor: password.length >= 8 ? 'pointer' : 'default',
                }}
                type="submit"
                disabled={password.length < 8 || status === 'loading'}
              >
                {status === 'loading' ? 'Updating…' : 'Set password'}
                {status !== 'loading' && (
                  <svg viewBox="0 0 24 24" style={s.arrow}><path d="M4 12h16M14 6l6 6-6 6"/></svg>
                )}
              </button>
            </form>
          </>
        )}
      </main>

      <p style={s.support}>
        Need help? <a href="https://cal.com/trevorgreen/30min" target="_blank" rel="noopener" style={s.supportLink}>Talk to Trevor</a>
      </p>
    </div>
  );
}

const s = {
  root: {
    margin: 0, minHeight: '100svh', background: '#000', color: '#f6f4f0',
    font: '15px/1.5 system-ui,sans-serif', display: 'flex', flexDirection: 'column' as const,
    position: 'relative' as const, isolation: 'isolate' as const,
  },
  engraving: {
    position: 'fixed' as const, inset: 0, width: '100%', height: '100%', zIndex: -1,
    stroke: '#fff', opacity: 0.045, strokeWidth: 0.65, fill: 'none', pointerEvents: 'none' as const,
  },
  header: { height: 140, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 },
  logo: { width: 100, height: 100, objectFit: 'contain' as const, mixBlendMode: 'screen' as const },
  main: {
    margin: '0 auto', background: 'linear-gradient(145deg,#1a1a1d,#111113)',
    border: '1px solid rgba(255,255,255,.12)', borderRadius: 24,
    width: 'calc(100% - 32px)', padding: '28px 22px 26px', maxWidth: 408,
  },
  iconWrap: {
    width: 56, height: 56, display: 'grid', placeItems: 'center' as const,
    borderRadius: 16, border: '1px solid rgba(255,255,255,.18)',
    background: 'linear-gradient(130deg,#363638,#161618)', marginBottom: 20,
  },
  icon: { width: 26, height: 26, stroke: '#4ade80', fill: 'none', strokeWidth: 2 },
  h1: { fontSize: 24, fontWeight: 450, letterSpacing: '-0.8px', margin: '0 0 10px' },
  p: { color: '#98989e', fontSize: 14, margin: '0 0 24px' },
  errorP: { color: '#f87171', fontSize: 13, margin: '-8px 0 16px' },
  label: { display: 'block', fontSize: 10, letterSpacing: '1.4px', color: '#b5b3b2', margin: '20px 0 8px' },
  fieldWrap: {
    display: 'flex', alignItems: 'center',
    background: '#1c1c1e', border: '1px solid rgba(255,255,255,.12)',
    borderRadius: 14, padding: '0 6px 0 15px', minHeight: 56,
  },
  input: { background: 'none', color: '#f6f4f0', border: 0, padding: '16px 0', width: '100%', outline: 0, fontSize: 15 },
  fieldBtn: { background: 'none', border: 0, display: 'grid', placeItems: 'center' as const, minWidth: 44, height: 44, color: '#aaa', cursor: 'pointer' },
  fieldBtnIcon: { width: 18, height: 18, stroke: 'currentColor', fill: 'none', strokeWidth: 1.5 },
  primary: {
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
    background: '#d49a69', color: '#160e08', border: '1px solid #d49a69', borderRadius: 28,
    minHeight: 54, width: '100%', fontWeight: 550, fontSize: 15, cursor: 'pointer', marginTop: 24,
  },
  arrow: { width: 18, height: 18, stroke: 'currentColor', fill: 'none', strokeWidth: 1.8 },
  support: { textAlign: 'center' as const, color: '#8e8e93', fontSize: 12, margin: '20px 0 30px' },
  supportLink: { color: '#d49a69', textDecoration: 'none' },
} as const;
