'use client';
// ForgePipeline Client Portal — Login V3.2.1
// Design: Trevor_HQ/04_Forge/ForgePipeline-Login-V3.2_1.html
// Auth: Supabase Auth

import React, { useEffect, useState, useCallback } from 'react';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import { useRouter } from 'next/navigation';
import s from './login.module.css';

// ─── Device token local storage (V3.2 spec) ─────────────────────────────────
// NEVER store full email or password. Only: firstName, maskedEmail, opaque token.
const DEVICE_KEY = 'fp_device_v1';

interface DeviceMemory {
  firstName: string;
  maskedEmail: string;
  deviceToken: string; // opaque UUID, never the email
  clientSince: number; // year
}

function getDeviceMemory(): DeviceMemory | null {
  try {
    const raw = localStorage.getItem(DEVICE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as DeviceMemory;
  } catch {
    return null;
  }
}

function saveDeviceMemory(mem: DeviceMemory) {
  try {
    localStorage.setItem(DEVICE_KEY, JSON.stringify(mem));
  } catch {}
}

function clearDeviceMemory() {
  try {
    localStorage.removeItem(DEVICE_KEY);
  } catch {}
}

function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!domain) return email;
  const masked = user.slice(0, 4) + '••••@••••.' + domain.split('.').pop();
  return masked;
}

function timeGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

// ─── WebAuthn / Passkey ───────────────────────────────────────────────────────
// Supabase passkey support requires explicit plan configuration.
// If not configured: show preview dialog. Mark as TODO for production.
function isWebAuthnAvailable(): boolean {
  return typeof window !== 'undefined' && !!window.PublicKeyCredential;
}

// ─── Rate limiting (client-side, server-side enforced by Supabase) ────────────
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 min

interface AttemptState {
  count: number;
  lockedUntil: number;
}

function getAttempts(): AttemptState {
  try {
    const raw = sessionStorage.getItem('fp_login_attempts');
    if (!raw) return { count: 0, lockedUntil: 0 };
    return JSON.parse(raw);
  } catch {
    return { count: 0, lockedUntil: 0 };
  }
}

function recordAttempt() {
  const state = getAttempts();
  const newCount = state.count + 1;
  const lockedUntil = newCount >= MAX_ATTEMPTS ? Date.now() + LOCKOUT_MS : 0;
  try {
    sessionStorage.setItem('fp_login_attempts', JSON.stringify({ count: newCount, lockedUntil }));
  } catch {}
}

function clearAttempts() {
  try { sessionStorage.removeItem('fp_login_attempts'); } catch {}
}

// ─── Modal types ─────────────────────────────────────────────────────────────
type ModalKind = 'help' | 'reset' | 'reset-sent' | 'passkey' | null;

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClientComponentClient();

  // Form state
  const [deviceMem, setDeviceMem] = useState<DeviceMemory | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState<ModalKind>(null);
  const [resetEmail, setResetEmail] = useState('');

  // Load device memory on mount
  useEffect(() => {
    const mem = getDeviceMemory();
    if (mem) {
      setDeviceMem(mem);
      setRemember(true);
    }
  }, []);

  // "Not you?" — clear device memory and show standard form
  const switchUser = useCallback(() => {
    clearDeviceMemory();
    setDeviceMem(null);
    setEmail('');
    setPassword('');
    setRemember(false);
    setError('');
  }, []);

  // Form submit
  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Rate limit check
    const attempts = getAttempts();
    if (attempts.lockedUntil > Date.now()) {
      const mins = Math.ceil((attempts.lockedUntil - Date.now()) / 60000);
      setError(`Too many attempts. Try again in ${mins} minute${mins !== 1 ? 's' : ''}.`);
      return;
    }

    const loginEmail = deviceMem ? '' : email; // we need actual email for Supabase
    // Note: when device mem is active, we don't have the full email client-side.
    // The device token is submitted to /api/portal/auth/token-login instead.
    const actualEmail = deviceMem ? null : email;

    if (!actualEmail && !deviceMem) {
      setError('Please enter your email address.');
      return;
    }

    setLoading(true);

    try {
      let authResult;

      if (deviceMem) {
        // Token-based login: exchange device token + password via API
        const res = await fetch('/api/portal/auth/token-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deviceToken: deviceMem.deviceToken, password }),
        });
        authResult = await res.json();
        if (!res.ok) throw new Error(authResult.error || 'Invalid credentials');
      } else {
        // Standard email+password login
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: actualEmail!,
          password,
        });
        if (authError) throw authError;
      }

      // Success — save device memory if "Remember me" checked
      if (remember) {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { data: dbUser } = await supabase
            .from('users')
            .select('name')
            .eq('supabase_id', user.id)
            .single()
            .throwOnError();

          const firstName = (dbUser as { name?: string })?.name?.split(' ')[0] || 'there';
          const year = new Date(user.created_at || Date.now()).getFullYear();
          const deviceToken = crypto.randomUUID(); // opaque, not the email

          saveDeviceMemory({
            firstName,
            maskedEmail: maskEmail(user.email || ''),
            deviceToken,
            clientSince: year,
          });

          // Store the token server-side so token-login can verify it later
          await fetch('/api/portal/auth/register-device', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ deviceToken, userId: user.id }),
          }).catch(() => {}); // non-critical
        }
      }

      clearAttempts();
      router.push('/portal');
    } catch (err: unknown) {
      recordAttempt();
      // Generic error — NEVER expose "user not found" vs "wrong password"
      setError('Incorrect email or password. Please try again.');
      setPassword('');
    } finally {
      setLoading(false);
    }
  }, [deviceMem, email, password, remember, supabase, router]);

  // Password reset
  const handleReset = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail) return;
    // Send reset — same message whether email exists or not (security)
    await supabase.auth.resetPasswordForEmail(resetEmail, {
      redirectTo: `${window.location.origin}/auth/confirm`,
      // /auth/confirm is a click-through page that prevents link scanners from burning the code.
      // The user sees a 'Continue' button; only their click exchanges the PKCE code.
    }).catch(() => {});
    setModal('reset-sent');
  }, [resetEmail, supabase]);

  const isMasked = !!deviceMem;
  const signInDisabled = !password || loading;
  const greeting = isMasked
    ? `${timeGreeting()}, ${deviceMem!.firstName}`
    : 'Welcome back.';

  return (
    <div className={s.root}>
      {/* Background engraving (matches V3.2 SVG exactly) */}
      <svg className={s.engraving} viewBox="0 0 1300 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
        {Array.from({ length: 34 }, (_, i) => {
          const y = 210 + i * 9;
          const cy = y + 260;
          return (
            <path key={i} d={`M-200 ${y} C100 ${y - 30} 130 ${cy} 390 ${y + 60} S700 ${y - 90} 1500 ${y + 60}`} />
          );
        })}
      </svg>

      {/* Header — logo centred, help top-right */}
      <header className={s.header}>
        {/* V3.2 logo — exact match to Trevor_HQ/04_Forge/ForgePipeline-Login-V3.2.html */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/fp-logo.webp" className={s.logo} alt="ForgePipeline AI" />
        <button
          className={s.helpBtn}
          onClick={() => setModal('help')}
          aria-label="Help"
        >
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/></svg>
        </button>
      </header>

      {/* Login card */}
      <main className={s.main}>
        <h1 className={s.greeting}>{greeting}</h1>

        {isMasked ? (
          <p className={s.tenure}>Client since {deviceMem!.clientSince}</p>
        ) : (
          <p className={s.tenure} style={{ marginBottom: 25 }}>&nbsp;</p>
        )}

        <form className={s.form} onSubmit={handleSubmit} noValidate>
          {/* Email row */}
          <label className={s.label} htmlFor="email">EMAIL ADDRESS</label>

          {isMasked ? (
            /* Returning user: show masked email + "Not you?" */
            <div className={s.masked}>
              <span>{deviceMem!.maskedEmail}</span>
              <button type="button" className={s.notYou} onClick={switchUser}>
                Not you?
              </button>
            </div>
          ) : (
            /* Standard: email input */
            <div className={s.field}>
              <input
                id="email"
                className={s.fieldInput}
                type="email"
                autoComplete="username"
                required
                placeholder="you@company.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                disabled={loading}
              />
            </div>
          )}

          {/* Password row */}
          <label className={s.label} htmlFor="password">PASSWORD</label>
          <div className={s.field}>
            <input
              id="password"
              className={s.fieldInput}
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              placeholder="Enter your password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              disabled={loading}
              style={{ fontSize: 15 }}
            />

            {/* Face ID / Passkey button */}
            <button
              type="button"
              className={s.fieldBtn}
              aria-label="Sign in with passkey"
              onClick={() => setModal('passkey')}
            >
              {/* Face ID icon */}
              <svg viewBox="0 0 24 24">
                <path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M8 8v2M16 8v2M12 8v5h-1M8 16q4 3 8 0"/>
              </svg>
            </button>

            {/* Show/hide password */}
            <button
              type="button"
              className={s.fieldBtn}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword(v => !v)}
            >
              <svg viewBox="0 0 24 24">
                {showPassword ? (
                  <><path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></>
                ) : (
                  <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>
                )}
              </svg>
            </button>
          </div>

          {/* Error */}
          {error && <p className={s.error}>{error}</p>}

          {/* Options row */}
          <div className={s.options}>
            <label className={s.rememberLabel}>
              <input
                type="checkbox"
                checked={remember}
                onChange={e => setRemember(e.target.checked)}
              />
              Remember me
            </label>
            <button
              type="button"
              className={s.forgotBtn}
              onClick={() => { setResetEmail(email); setModal('reset'); }}
            >
              Forgot password?
            </button>
          </div>

          {/* Sign in */}
          <button
            id="signIn"
            type="submit"
            className={s.primaryBtn}
            disabled={signInDisabled}
          >
            {loading ? 'Signing in…' : 'Sign in'}
            {!loading && (
              <svg viewBox="0 0 24 24"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
            )}
          </button>
        </form>
      </main>

      <p className={s.support}>
        Need a hand?{' '}
        <a href="https://cal.com/trevorgreen/30min" target="_blank" rel="noopener">
          Talk to Trevor
        </a>
      </p>

      <footer className={s.footer}>
        <nav className={s.footerNav}>
          <button onClick={() => setModal('help')}>Help</button>
          {' · '}
          <a href="/privacy-policy">Privacy</a>
          {' · '}
          <a href="/terms-of-service">Terms</a>
        </nav>
        <p className={s.footerP}>
          Use of this app is subject to the ForgePipeline AI Terms of Service and Privacy Policy.
        </p>
      </footer>

      {/* ─── Modals ─────────────────────────────────────────────────────── */}
      {modal && (
        <div className={s.dialogOverlay} onClick={() => setModal(null)}>
          <div className={s.dialogCard} onClick={e => e.stopPropagation()}>

            {modal === 'help' && (
              <>
                <h2>Let&rsquo;s get you in.</h2>
                <p>Use the email associated with your ForgePipeline account. Trevor can help with access or setup.</p>
                <a href="https://cal.com/trevorgreen/30min" target="_blank" rel="noopener">
                  Book a call with Trevor ↗
                </a>
                <button className={s.dialogClose} onClick={() => setModal(null)}>Close</button>
              </>
            )}

            {modal === 'reset' && (
              <>
                <h2>Reset your password</h2>
                <p>Enter your account email. If it matches, you&rsquo;ll receive a reset link.</p>
                <form onSubmit={handleReset}>
                  <label className={s.label} htmlFor="resetEmail">EMAIL ADDRESS</label>
                  <div className={s.field}>
                    <input
                      id="resetEmail"
                      className={s.fieldInput}
                      type="email"
                      autoComplete="email"
                      placeholder="you@company.com"
                      required
                      value={resetEmail}
                      onChange={e => setResetEmail(e.target.value)}
                    />
                  </div>
                  <button type="submit" className={s.dialogPrimary}>Request reset link</button>
                </form>
                <button className={s.dialogClose} onClick={() => setModal(null)}>Cancel</button>
              </>
            )}

            {modal === 'reset-sent' && (
              <>
                <h2>Check your email</h2>
                {/* Same message whether email exists or not — no user enumeration */}
                <p>If an account exists for that email, we&rsquo;ve sent a reset link.</p>
                <button className={s.dialogPrimary} onClick={() => setModal(null)}>Done</button>
              </>
            )}

            {modal === 'passkey' && (
              <>
                <h2>Sign in with passkey</h2>
                <p>Available once Tara is installed on your home screen.</p>
                {/* TODO (later item): wire WebAuthn when Supabase passkeys are configured.
                    Check: isWebAuthnAvailable() && supabase auth passkey option enabled */}
                <button className={s.dialogPrimary} onClick={() => setModal(null)}>Done</button>
              </>
            )}

          </div>
        </div>
      )}
    </div>
  );
}
