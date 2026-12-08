'use client';

import Link from 'next/link';
import { FormEvent, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

const INDUSTRY_OPTIONS = [
  { value: 'roofer', label: 'Roofing' },
  { value: 'hvac', label: 'HVAC' },
  { value: 'plumber', label: 'Plumbing' },
  { value: 'electrician', label: 'Electrical' },
  { value: 'landscaper', label: 'Landscaping' },
  { value: 'tree_service', label: 'Tree Service' },
  { value: 'pest_control', label: 'Pest Control' },
  { value: 'general_contractor', label: 'General Contractor' },
  { value: 'custom', label: 'Other / Custom' },
] as const;

interface OnboardingPageClientProps {
  initialData: {
    firstName: string;
    lastName: string;
    email: string;
    company: string;
  };
}

export function OnboardingPageClient({ initialData }: OnboardingPageClientProps) {
  const router = useRouter();
  const [industry, setIndustry] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [timezone, setTimezone] = useState('America/New_York');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const ownerName = useMemo(
    () => `${initialData.firstName} ${initialData.lastName}`.trim() || 'your team',
    [initialData.firstName, initialData.lastName],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    const response = await fetch('/api/onboarding/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        industry,
        phone,
        website,
        city,
        state,
        timezone,
      }),
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      setError(payload?.error ?? 'Failed to complete onboarding');
      setLoading(false);
      return;
    }

    router.replace('/dashboard');
    router.refresh();
  }

  return (
    <main className="min-h-screen bg-black text-white flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl">
        <div className="flex items-center justify-center gap-2 mb-10">
          <div className="w-8 h-8 rounded bg-green-500 flex items-center justify-center">
            <span className="text-black font-black text-sm">FP</span>
          </div>
          <span className="font-black text-lg tracking-tight">ForgePipeline</span>
          <span className="text-xs text-green-400 font-mono">AI</span>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 md:p-10">
          <div className="mb-8">
            <h1 className="text-3xl font-black text-white mb-2">Finish your setup</h1>
            <p className="text-zinc-500">
              We’ve got <span className="text-white font-semibold">{initialData.company || 'your business'}</span> and {ownerName}. Add the last few business details so we can create your workspace correctly.
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-2 mb-8">
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
              <p className="text-xs uppercase tracking-wide text-zinc-500 mb-1">Owner</p>
              <p className="text-sm text-white">{ownerName}</p>
            </div>
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
              <p className="text-xs uppercase tracking-wide text-zinc-500 mb-1">Email</p>
              <p className="text-sm text-white break-all">{initialData.email}</p>
            </div>
          </div>

          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="industry" className="block text-sm text-zinc-400 mb-1">Industry</label>
              <select
                id="industry"
                name="industry"
                required
                value={industry}
                onChange={(event) => setIndustry(event.target.value)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-3 text-white text-sm focus:outline-none focus:border-green-500"
              >
                <option value="">Select your business type</option>
                {INDUSTRY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label htmlFor="phone" className="block text-sm text-zinc-400 mb-1">Business phone</label>
                <input id="phone" name="phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="(555) 555-5555" className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-3 text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-green-500" />
              </div>
              <div>
                <label htmlFor="website" className="block text-sm text-zinc-400 mb-1">Website</label>
                <input id="website" name="website" type="url" value={website} onChange={(event) => setWebsite(event.target.value)} placeholder="https://example.com" className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-3 text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-green-500" />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label htmlFor="city" className="block text-sm text-zinc-400 mb-1">City</label>
                <input id="city" name="city" type="text" value={city} onChange={(event) => setCity(event.target.value)} className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-3 text-white text-sm focus:outline-none focus:border-green-500" />
              </div>
              <div>
                <label htmlFor="state" className="block text-sm text-zinc-400 mb-1">State</label>
                <input id="state" name="state" type="text" value={state} onChange={(event) => setState(event.target.value)} className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-3 text-white text-sm focus:outline-none focus:border-green-500" />
              </div>
              <div>
                <label htmlFor="timezone" className="block text-sm text-zinc-400 mb-1">Timezone</label>
                <input id="timezone" name="timezone" type="text" value={timezone} onChange={(event) => setTimezone(event.target.value)} className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-3 text-white text-sm focus:outline-none focus:border-green-500" />
              </div>
            </div>

            {error && <p className="text-sm text-red-400" role="alert">{error}</p>}

            <button type="submit" disabled={loading} className="w-full bg-green-500 hover:bg-green-400 text-black font-bold py-4 rounded-xl text-base transition disabled:opacity-70">
              {loading ? 'Creating workspace…' : 'Create my workspace →'}
            </button>
          </form>

          <p className="text-center text-xs text-zinc-600 mt-5">
            Need to use a different account? <Link href="/auth/login" className="text-green-400 hover:underline">Sign in</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
