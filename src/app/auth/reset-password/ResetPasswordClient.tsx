'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

export function ResetPasswordClient() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error' | 'invalid'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);

  // Supabase embeds the recovery token in the URL hash — wait for it to be parsed
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    let mounted = true;

    async function initSession() {
      // 1. Check if there's a 'code' query param (PKCE flow)
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      if (code) {
        try {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (!mounted) return;
          if (error) {
            setStatus('invalid');
            return;
          }
          setSessionReady(true);
          return;
        } catch {
          if (!mounted) return;
          setStatus('invalid');
          return;
        }
      }

      // 2. Listen for PASSWORD_RECOVERY event (implicit grant / hash flow)
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
        if (!mounted) return;
        if (event === 'PASSWORD_RECOVERY') {
          setSessionReady(true);
        } else if (event === 'SIGNED_IN') {
          setSessionReady(true);
        }
      });

      // 3. Check if already signed in
      const { data: { session } } = await supabase.auth.getSession();
      if (!mounted) return;
      if (session) {
        setSessionReady(true);
        return;
      }

      // 4. Fallback timeout — if nothing fires in 8s, the link is invalid
      const timer = setTimeout(() => {
        if (!mounted) return;
        setStatus((prev) => (prev === 'idle' ? 'invalid' : prev));
      }, 8000);

      return () => {
        subscription.unsubscribe();
        clearTimeout(timer);
      };
    }

    const cleanup = initSession();
    return () => {
      mounted = false;
      cleanup?.then?.((fn) => fn?.());
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setStatus('loading');
    const supabase = getSupabaseBrowserClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });

    if (updateError) {
      setError(updateError.message);
      setStatus('error');
      return;
    }

    setStatus('success');
    setTimeout(() => router.replace('/dashboard'), 2000);
  }

  // ── Invalid / expired link ──────────────────────────────────────────────────
  if (status === 'invalid') {
    return (
      <main className="min-h-screen bg-black text-white flex items-center justify-center px-4">
        <div className="w-full max-w-md">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <h1 className="text-xl font-black text-white mb-2">Link expired</h1>
            <p className="text-zinc-400 text-sm mb-6">
              This password reset link has expired or already been used.
            </p>
            <Link
              href="/auth/forgot-password"
              className="inline-block bg-green-500 hover:bg-green-400 text-black font-bold py-2.5 px-6 rounded-lg text-sm transition"
            >
              Request a new link
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // ── Success ─────────────────────────────────────────────────────────────────
  if (status === 'success') {
    return (
      <main className="min-h-screen bg-black text-white flex items-center justify-center px-4">
        <div className="w-full max-w-md">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-full bg-green-500/10 border border-green-500/30 flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h1 className="text-xl font-black text-white mb-2">Password updated</h1>
            <p className="text-zinc-400 text-sm">Redirecting you to your dashboard…</p>
          </div>
        </div>
      </main>
    );
  }

  // ── Main form ────────────────────────────────────────────────────────────────
  return (
    <main className="min-h-screen bg-black text-white flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex items-center justify-center gap-2 mb-8">
          <div className="w-8 h-8 rounded bg-green-500 flex items-center justify-center">
            <span className="text-black font-black text-sm">FP</span>
          </div>
          <span className="font-black text-lg tracking-tight">ForgePipeline</span>
          <span className="text-xs text-green-400 font-mono">AI</span>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8">
          <h1 className="text-2xl font-black text-white mb-2">Set new password</h1>
          <p className="text-zinc-500 text-sm mb-6">
            {sessionReady
              ? 'Choose a strong password for your account.'
              : 'Verifying your reset link…'}
          </p>

          {!sessionReady ? (
            <div className="flex justify-center py-8">
              <div className="w-6 h-6 border-2 border-zinc-700 border-t-green-500 rounded-full animate-spin" />
            </div>
          ) : (
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div>
                <label htmlFor="password" className="block text-sm text-zinc-400 mb-1">
                  New password
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Min. 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={status === 'loading'}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-green-500 disabled:opacity-50"
                />
              </div>
              <div>
                <label htmlFor="confirm" className="block text-sm text-zinc-400 mb-1">
                  Confirm password
                </label>
                <input
                  id="confirm"
                  name="confirm"
                  type="password"
                  required
                  autoComplete="new-password"
                  placeholder="Repeat your password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  disabled={status === 'loading'}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-green-500 disabled:opacity-50"
                />
              </div>

              {error && (
                <p className="text-sm text-red-400" role="alert">{error}</p>
              )}

              <button
                type="submit"
                disabled={status === 'loading'}
                className="w-full bg-green-500 hover:bg-green-400 text-black font-bold py-3 rounded-lg text-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {status === 'loading' ? 'Updating…' : 'Update password'}
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-sm text-zinc-600 mt-6">
          <Link href="/auth/login" className="text-zinc-500 hover:text-white transition">
            ← Back to login
          </Link>
        </p>
      </div>
    </main>
  );
}
