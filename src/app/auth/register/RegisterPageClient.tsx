'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

export function RegisterPageClient() {
  const router = useRouter();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    const supabase = getSupabaseBrowserClient();
    const emailRedirectTo = typeof window !== 'undefined'
      ? `${window.location.origin}/auth/callback?next=/onboarding`
      : undefined;

    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo,
        data: {
          firstName,
          lastName,
          company,
        },
      },
    });

    if (signUpError) {
      setError(signUpError.message);
      setLoading(false);
      return;
    }

    if (data.session) {
      router.replace('/onboarding');
      router.refresh();
      return;
    }

    setMessage('Check your email to confirm your account, then continue to onboarding.');
    setLoading(false);
  }

  return (
    <main className="min-h-screen bg-black text-white flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-center gap-2 mb-8">
          <div className="w-8 h-8 rounded bg-green-500 flex items-center justify-center">
            <span className="text-black font-black text-sm">FP</span>
          </div>
          <span className="font-black text-lg tracking-tight">ForgePipeline</span>
          <span className="text-xs text-green-400 font-mono">AI</span>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8">
          <div className="inline-flex items-center gap-2 bg-green-500/10 border border-green-500/20 rounded-full px-3 py-1 mb-4">
            <span className="text-xs text-green-400 font-medium">Setup required · Book a call with Trevor first</span>
          </div>
          <h1 className="text-2xl font-black text-white mb-2">Create your account</h1>
          <p className="text-zinc-500 text-sm mb-6">Already had your setup call? Create your account below. Need a setup call? <a href="https://cal.com/trevorgreen" className="text-green-400 underline">Book one here</a>.</p>

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="firstName" className="block text-sm text-zinc-400 mb-1">First name</label>
                <input id="firstName" name="firstName" type="text" required autoComplete="given-name" placeholder="John" value={firstName} onChange={(event) => setFirstName(event.target.value)} className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-green-500" />
              </div>
              <div>
                <label htmlFor="lastName" className="block text-sm text-zinc-400 mb-1">Last name</label>
                <input id="lastName" name="lastName" type="text" required autoComplete="family-name" placeholder="Doe" value={lastName} onChange={(event) => setLastName(event.target.value)} className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-green-500" />
              </div>
            </div>
            <div>
              <label htmlFor="email" className="block text-sm text-zinc-400 mb-1">Email</label>
              <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-green-500" />
            </div>
            <div>
              <label htmlFor="company" className="block text-sm text-zinc-400 mb-1">Business name</label>
              <input id="company" name="company" type="text" required autoComplete="organization" placeholder="Acme Roofing" value={company} onChange={(event) => setCompany(event.target.value)} className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-green-500" />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm text-zinc-400 mb-1">Password</label>
              <input id="password" name="password" type="password" required autoComplete="new-password" placeholder="Min. 8 characters" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2.5 text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-green-500" />
            </div>

            {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
            {message && <p className="text-sm text-green-400" role="status">{message}</p>}

            <button type="submit" disabled={loading} className="w-full bg-green-500 hover:bg-green-400 text-black font-bold py-3 rounded-lg text-sm transition">
              {loading ? 'Creating account…' : 'Create Account →'}
            </button>
          </form>

          <p className="text-center text-sm text-zinc-600 mt-6">
            Already have an account?{' '}
            <Link href="/auth/login" className="text-green-400 hover:underline">
              Sign in
            </Link>
          </p>
        </div>

        <p className="text-center text-xs text-zinc-700 mt-6">
          <Link href="/" className="hover:text-zinc-500 transition">← Back to home</Link>
        </p>
      </div>
    </main>
  );
}
