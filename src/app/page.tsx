// ForgePipeline AI — Marketing Home Page (STYLE LOCK v1 · Dec 2026)
import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { MarketingNav } from '@/components/marketing/Nav';
import { MarketingFooter } from '@/components/marketing/Footer';
import { TaraCallForm } from '@/components/marketing/TaraCallForm';

export const metadata: Metadata = {
  metadataBase: new URL('https://forgepipelineai.com'),
  title: 'ForgePipeline AI — Never Miss Another Roofing Lead',
  description:
    'Tara is your AI employee. She answers every call, qualifies roofing leads, and books jobs 24/7 — so you never lose work to a competitor who picked up the phone.',
  openGraph: {
    title: 'ForgePipeline AI — Never Miss Another Roofing Lead',
    description: 'Your AI employee answers every call, qualifies leads, and books jobs — 24/7.',
    url: 'https://forgepipelineai.com',
    siteName: 'ForgePipeline AI',
    type: 'website',
  },
};

// ── Shared tokens ─────────────────────────────────────────────────────────────
const BG = '#0B1220';
const SURFACE = '#111B2E';
const RAISED = '#1A263B';
const BORDER = '#2D3E56';
const ORANGE = '#FF6A00';
const MUTED = '#94A3B8';

// ── Inline SVG icons ──────────────────────────────────────────────────────────
function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="#22C55E" strokeWidth="2.5" className="w-5 h-5 shrink-0" aria-hidden>
      <path d="M4 10l5 5 7-9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PhoneIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden>
      <path d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1-9.4 0-17-7.6-17-17 0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1L6.6 10.8z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function HomePage() {
  return (
    <div style={{ background: BG, color: '#fff', fontFamily: "'Inter', system-ui, sans-serif" }}>
      <MarketingNav />

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <section
        aria-labelledby="hero-headline"
        style={{
          background: `radial-gradient(ellipse at 80% 0%, #48280e 0%, transparent 50%), ${BG}`,
          borderBottom: `1px solid ${BORDER}`,
        }}
      >
        <div className="max-w-7xl mx-auto px-6 py-24 md:py-32 grid md:grid-cols-2 gap-12 items-center">
          {/* Copy */}
          <div>
            <div
              className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold tracking-widest uppercase mb-7"
              style={{ background: '#FF6A0015', border: '1px solid #FF6A0040', color: ORANGE }}
            >
              <span className="w-2 h-2 rounded-full bg-[#FF6A00] animate-pulse" />
              AI employee for roofing &amp; local trades
            </div>

            <h1
              id="hero-headline"
              className="font-black leading-tight tracking-tight mb-6"
              style={{ fontSize: 'clamp(2.2rem, 5vw, 3.5rem)' }}
            >
              Never Miss Another
              <br />
              <span style={{ color: ORANGE }}>Roofing Lead.</span>
            </h1>

            <p className="text-lg leading-relaxed mb-8" style={{ color: MUTED, maxWidth: '28rem' }}>
              Meet <strong className="text-white">Tara</strong> — your AI employee. She answers every call, qualifies leads, and books jobs around the clock. No voicemail. No missed opportunities.
            </p>

            {/* Primary CTAs */}
            <div className="flex flex-col sm:flex-row gap-3 mb-6">
              <Link
                href="/auth/register"
                className="inline-flex items-center justify-center font-bold text-base px-7 py-4 rounded-xl transition-all"
                style={{ background: ORANGE, color: '#0B1220', boxShadow: '0 4px 24px #FF6A0040' }}
              >
                Start 14-day free trial
              </Link>

              {/* Voice CTA — disabled until Gate 1 owner call passes */}
              <span
                title="Coming soon — voice upgrade in progress"
                className="inline-flex items-center justify-center gap-2 font-bold text-base px-7 py-4 rounded-xl cursor-not-allowed select-none"
                style={{
                  border: `1px solid ${BORDER}`,
                  color: '#4a5568',
                  opacity: 0.6,
                  background: SURFACE,
                }}
                aria-disabled="true"
              >
                <PhoneIcon className="w-5 h-5" />
                Call Tara: (470) 934-3444
                <span
                  className="text-xs font-normal ml-1 px-1.5 py-0.5 rounded"
                  style={{ background: RAISED, color: '#94A3B8' }}
                >
                  Soon
                </span>
              </span>
            </div>

            <p className="text-sm" style={{ color: '#64748b' }}>
              14-day free trial · No credit card required · Setup in under 48 hours
            </p>
          </div>

          {/* Tara visual */}
          <div className="flex justify-center md:justify-end">
            <div
              className="relative w-80 h-80 md:w-96 md:h-96 rounded-3xl overflow-hidden flex items-end justify-center"
              style={{
                background: `linear-gradient(160deg, ${RAISED}, ${SURFACE})`,
                border: `1px solid ${BORDER}`,
                boxShadow: `0 24px 60px #000a`,
              }}
            >
              {/* Orange glow */}
              <div
                className="absolute inset-0 opacity-30"
                style={{ background: 'radial-gradient(ellipse at 80% 0%, #FF6A00, transparent 60%)' }}
                aria-hidden
              />
              {/* Tara avatar */}
              <Image
                src="/tara-avatar.svg"
                alt="Tara — your AI employee"
                width={280}
                height={280}
                className="relative z-10 object-contain"
                priority
              />
              {/* Speech bubble */}
              <div
                className="absolute bottom-6 left-6 right-6 rounded-xl px-4 py-3 text-sm z-20"
                style={{ background: RAISED, border: `1px solid ${ORANGE}50` }}
              >
                <span style={{ color: ORANGE }} className="font-bold">Tara: </span>
                <span style={{ color: '#e2e8f0' }}>
                  "Hi, this is Tara, an AI employee for <strong className="text-white">your company</strong>. How can I help you today?"
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Social proof bar ─────────────────────────────────────────────── */}
      <section
        className="border-b"
        style={{ background: SURFACE, borderColor: BORDER }}
        aria-label="Supported trades"
      >
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-wrap items-center justify-center gap-6 text-sm"
          style={{ color: MUTED }}>
          <span className="font-semibold text-white">Works for:</span>
          {['Roofing', 'HVAC', 'Plumbing', 'Electrical', 'Landscaping', 'Pest Control'].map((t) => (
            <span key={t} className="flex items-center gap-1.5">
              <CheckIcon />
              {t}
            </span>
          ))}
        </div>
      </section>

      {/* ── 3-Step How it Works ─────────────────────────────────────────── */}
      <section
        id="how-it-works"
        aria-labelledby="how-heading"
        className="max-w-7xl mx-auto px-6 py-24"
      >
        <div className="text-center mb-16">
          <p className="text-sm font-bold tracking-widest uppercase mb-3" style={{ color: ORANGE }}>How it works</p>
          <h2 id="how-heading" className="font-black text-4xl md:text-5xl text-white mb-4">
            Tara works every minute you&apos;re on the roof
          </h2>
          <p className="text-lg max-w-2xl mx-auto" style={{ color: MUTED }}>
            Set up once. Tara handles every inbound call and text — qualifying leads and booking jobs while you work.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              step: '01',
              title: 'Customer calls your number',
              body: 'Tara picks up instantly — no voicemail, no waiting. She greets the caller as your AI employee and immediately asks what they need.',
              icon: '📞',
            },
            {
              step: '02',
              title: 'Tara qualifies the lead',
              body: "She asks the right questions: job type, roof condition, timeframe, budget. Hot leads are flagged to you right away. Cold leads get a polite follow-up.",
              icon: '🎯',
            },
            {
              step: '03',
              title: 'Job is booked, you get the summary',
              body: "Tara books the appointment, sends a confirmation text, and delivers you a full lead summary. You show up. The job is already sold.",
              icon: '✅',
            },
          ].map((s) => (
            <div
              key={s.step}
              className="rounded-2xl p-7 relative overflow-hidden"
              style={{ background: SURFACE, border: `1px solid ${BORDER}` }}
            >
              <div
                className="text-5xl font-black absolute top-4 right-5 opacity-10 select-none"
                style={{ color: ORANGE }}
                aria-hidden
              >
                {s.step}
              </div>
              <div className="text-3xl mb-5" aria-hidden>{s.icon}</div>
              <h3 className="font-bold text-white text-xl mb-3">{s.title}</h3>
              <p style={{ color: MUTED }} className="text-sm leading-relaxed">{s.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-10 text-center">
          <Link
            href="/how-it-works"
            className="text-sm font-semibold transition"
            style={{ color: ORANGE }}
          >
            See the full walkthrough →
          </Link>
        </div>
      </section>

      {/* ── Pricing preview ─────────────────────────────────────────────── */}
      <section
        aria-labelledby="pricing-heading"
        style={{ background: SURFACE, borderTop: `1px solid ${BORDER}`, borderBottom: `1px solid ${BORDER}` }}
      >
        <div className="max-w-7xl mx-auto px-6 py-24">
          <div className="text-center mb-16">
            <p className="text-sm font-bold tracking-widest uppercase mb-3" style={{ color: ORANGE }}>Pricing</p>
            <h2 id="pricing-heading" className="font-black text-4xl md:text-5xl text-white mb-4">
              One missed job pays for the whole month
            </h2>
            <p className="text-lg max-w-xl mx-auto" style={{ color: MUTED }}>
              14-day free trial on every plan. Cancel anytime. No credit card required to start.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {[
              {
                name: 'Starter',
                price: '$297',
                note: '/month after trial',
                features: ['1 location · 500 contacts', 'AI missed-call text-back (unlimited)', 'AI SMS conversation', 'Lead pipeline dashboard', 'Email support'],
                highlight: false,
              },
              {
                name: 'Growth',
                price: '$597',
                note: '/month after trial',
                features: ['3 locations · 2,000 contacts', 'Everything in Starter', 'Custom AI persona name', 'Automated follow-up sequences', 'GoHighLevel integration', 'Priority support'],
                highlight: true,
              },
              {
                name: 'Professional',
                price: '$997',
                note: '/month after trial',
                features: ['Unlimited locations & contacts', 'Everything in Growth', 'White-label ready', 'API access', 'Dedicated account manager'],
                highlight: false,
              },
            ].map((plan) => (
              <div
                key={plan.name}
                className="rounded-2xl p-7 relative"
                style={{
                  background: plan.highlight ? `${ORANGE}08` : BG,
                  border: `1px solid ${plan.highlight ? ORANGE + '50' : BORDER}`,
                }}
              >
                {plan.highlight && (
                  <div
                    className="absolute -top-3 left-1/2 -translate-x-1/2 text-xs font-bold px-4 py-1 rounded-full"
                    style={{ background: ORANGE, color: '#0B1220' }}
                  >
                    Most popular
                  </div>
                )}
                <h3 className="font-black text-white text-xl mb-1">{plan.name}</h3>
                <div className="mb-6">
                  <span className="text-4xl font-black text-white">{plan.price}</span>
                  <span className="text-sm ml-1" style={{ color: MUTED }}>{plan.note}</span>
                </div>
                <ul className="space-y-3 mb-7">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm" style={{ color: MUTED }}>
                      <CheckIcon />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/auth/register"
                  className="block w-full text-center font-bold py-3 rounded-xl text-sm transition"
                  style={
                    plan.highlight
                      ? { background: ORANGE, color: '#0B1220', boxShadow: '0 2px 12px #FF6A0040' }
                      : { border: `1px solid ${BORDER}`, color: '#fff', background: RAISED }
                  }
                >
                  Start 14-day free trial
                </Link>
              </div>
            ))}
          </div>

          <div className="mt-8 text-center">
            <Link href="/pricing" className="text-sm font-semibold transition" style={{ color: ORANGE }}>
              Full pricing details →
            </Link>
          </div>
        </div>
      </section>

      {/* ── Have Tara call you ──────────────────────────────────────────── */}
      <section
        id="tara-call"
        aria-labelledby="call-heading"
        className="max-w-7xl mx-auto px-6 py-24"
      >
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-10">
            <p className="text-sm font-bold tracking-widest uppercase mb-3" style={{ color: ORANGE }}>See Tara in action</p>
            <h2 id="call-heading" className="font-black text-3xl md:text-4xl text-white mb-4">
              Have Tara call you right now
            </h2>
            <p style={{ color: MUTED }}>
              Enter your number and Tara will call you within 60 seconds. Experience exactly what your customers hear.
            </p>
          </div>
          <TaraCallForm />
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
