'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

// ── Icons ─────────────────────────────────────────────────────────────────────
function MailIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-5 h-5 text-[#94A3B8]" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.5 5.5h15M2.5 5.5l7.5 6 7.5-6M2.5 5.5v9a1 1 0 001 1h13a1 1 0 001-1v-9" />
    </svg>
  );
}
function LockIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-5 h-5 text-[#94A3B8]" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 9V7a4 4 0 118 0v2M4 9h12a1 1 0 011 1v7a1 1 0 01-1 1H4a1 1 0 01-1-1v-7a1 1 0 011-1z" />
    </svg>
  );
}
function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-5 h-5" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M1.5 10s3.5-6 8.5-6 8.5 6 8.5 6-3.5 6-8.5 6-8.5-6-8.5-6z" />
      <circle cx="10" cy="10" r="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-5 h-5" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M2 2l16 16M8.5 8.5a3 3 0 004 4M6 6a9 9 0 00-4.5 4s3.5 6 8.5 6a9 9 0 004.5-1.2M9 4.1A9 9 0 0118.5 10s-1.5 3-4.5 4.5" />
    </svg>
  );
}

// ── FP Logo mark (shown until official logo is set) ───────────────────────────
function FPLogo({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-label="ForgePipeline AI" role="img">
      {/* P — white */}
      <path d="M14 8h16a8 8 0 010 16H22v16H14V8z" fill="#FFFFFF" />
      {/* F — orange, nested */}
      <path d="M14 8h12v7H21v5h8v7h-8v13h-7V8z" fill="#FF6A00" />
    </svg>
  );
}

export function LoginPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const callbackUrl = searchParams.get('callbackUrl') || '/dashboard';

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = getSupabaseBrowserClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      setError(signInError.message);
      setLoading(false);
      return;
    }
    router.replace(callbackUrl);
    router.refresh();
  }

  return (
    <main
      className="min-h-screen flex flex-col items-center justify-center px-4 py-10"
      style={{
        background: 'radial-gradient(ellipse at 90% 110%, #48280e 0%, transparent 55%), #0B1220',
        fontFamily: "'Inter', system-ui, sans-serif",
      }}
    >
      {/* ── Logo ── */}
      <div className="flex flex-col items-center gap-2 mb-8 select-none">
        <FPLogo size={52} />
        <div className="text-center leading-tight">
          <div className="text-white font-black text-xl tracking-tight">FORGE</div>
          <div className="text-[#FF6A00] font-black text-sm tracking-widest">PIPELINE AI</div>
        </div>
      </div>

      {/* ── Card ── */}
      <div
        className="w-full max-w-[480px] rounded-2xl px-8 py-10 border border-[#2D3E56]"
        style={{ background: 'linear-gradient(145deg, #1A263B, #111B2E 70%)' }}
      >
        <h1 className="text-white text-[28px] font-bold tracking-tight mb-1">Welcome back</h1>
        <p className="text-[#94A3B8] text-sm mb-7">Sign in to your ForgePipeline AI account.</p>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {/* Email */}
          <div>
            <label htmlFor="email" className="block text-white text-sm font-semibold mb-2 md:hidden">
              Email
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                <MailIcon />
              </span>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
                className="w-full bg-[#0B1220] border border-[#2D3E56] rounded-xl pl-11 pr-4 py-3 text-white text-sm placeholder:text-[#94A3B8] focus:outline-none focus:border-[#FF6A00] focus:ring-1 focus:ring-[#FF6A00] transition disabled:opacity-50"
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <label htmlFor="password" className="block text-white text-sm font-semibold mb-2 md:hidden">
              Password
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                <LockIcon />
              </span>
              <input
                id="password"
                type={showPw ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                className="w-full bg-[#0B1220] border border-[#2D3E56] rounded-xl pl-11 pr-11 py-3 text-white text-sm placeholder:text-[#94A3B8] focus:outline-none focus:border-[#FF6A00] focus:ring-1 focus:ring-[#FF6A00] transition disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-white transition"
              >
                <EyeIcon visible={showPw} />
              </button>
            </div>
          </div>

          {/* Remember + Forgot */}
          <div className="flex items-center justify-between gap-4">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="w-4 h-4 rounded border-[#2D3E56] bg-[#0B1220] accent-[#FF6A00] cursor-pointer"
              />
              <span className="text-white text-sm">Remember me</span>
            </label>
            <Link
              href="/auth/forgot-password"
              className="text-[#FF6A00] text-sm hover:text-[#FFB17B] transition"
            >
              Forgot password?
            </Link>
          </div>

          {/* Error */}
          {error && (
            <p className="text-[#EF4444] text-sm bg-[#EF444415] border border-[#EF444430] rounded-lg px-3 py-2" role="alert">
              {error}
            </p>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full font-bold text-sm py-3 rounded-xl transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            style={{
              background: '#FF6A00',
              color: '#0B1220',
              boxShadow: '0 4px 20px #FF6A0040',
            }}
          >
            {loading ? 'Signing in…' : 'Log in'}
          </button>
        </form>

        <p className="text-center text-sm text-[#94A3B8] mt-6">
          New here?{' '}
          <Link href="/auth/register" className="text-[#FF6A00] hover:text-[#FFB17B] transition">
            Sign up
          </Link>
        </p>
      </div>
    </main>
  );
}
