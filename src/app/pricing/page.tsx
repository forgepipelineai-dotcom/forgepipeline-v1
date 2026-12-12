import type { Metadata } from 'next';
import Link from 'next/link';
import { MarketingNav } from '@/components/marketing/Nav';
import { MarketingFooter } from '@/components/marketing/Footer';

export const metadata: Metadata = {
  title: 'Pricing — ForgePipeline AI',
  description: 'Start with a 14-day free trial. Plans from $297/month. One missed roofing job pays for the whole month.',
};

const BG = '#0B1220';
const SURFACE = '#111B2E';
const RAISED = '#1A263B';
const BORDER = '#2D3E56';
const ORANGE = '#FF6A00';
const MUTED = '#94A3B8';

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="#22C55E" strokeWidth="2.5" className="w-5 h-5 shrink-0" aria-hidden>
      <path d="M4 10l5 5 7-9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ── FEATURE FLAGS (flip each to true only after Kaz PASS on corresponding gate)
const FLAGS = {
  F4_PASS: false,         // Starter: missed-call text-back — enable when F4 passes
  FOLLOWUP_PASS: false,   // Growth/Pro: automated follow-up — enable when gate passes
  INTEGRATIONS_PASS: false, // Growth/Pro: GHL integration — enable when gate passes
  REPORTS_PASS: false,    // Growth/Pro: analytics & reports — enable when gate passes
  TEAM_LOGINS_PASS: false, // Growth/Pro: team logins — enable when gate passes
  CUSTOM_WF_PASS: false,  // Growth/Pro: custom workflows — enable when gate passes
  SECURITY_GATE_SIGNED: false, // All plans: trial CTA — enable when Security Gate signed off
};

const COMING_SOON = '🔜 Coming soon';

const plans = [
  {
    name: 'Starter',
    price: '$297',
    desc: 'Solo operators and small crews',
    features: [
      '1 business location',
      '500 contacts',
      ...(FLAGS.F4_PASS ? ['AI missed-call text-back (unlimited)'] : []),
      'AI SMS conversation & lead qualification',
      'Lead pipeline dashboard',
      'Booking link via text',
      'Email support',
    ],
    cta: FLAGS.SECURITY_GATE_SIGNED ? 'Start 14-day free trial' : 'Book a setup call',
    ctaHref: FLAGS.SECURITY_GATE_SIGNED ? '/auth/register' : 'https://cal.com/trevorgreen',
    highlight: false,
    badge: null,
  },
  {
    name: 'Growth',
    price: '$597',
    desc: 'Multi-crew operations ready to scale',
    features: [
      'Up to 3 locations',
      '2,000 contacts',
      'Everything in Starter',
      'Custom AI employee name',
      FLAGS.FOLLOWUP_PASS ? 'Automated follow-up sequences' : `${COMING_SOON}: Automated follow-up`,
      FLAGS.INTEGRATIONS_PASS ? 'GoHighLevel integration' : `${COMING_SOON}: GoHighLevel integration`,
      FLAGS.REPORTS_PASS ? 'Advanced analytics & reports' : `${COMING_SOON}: Analytics & reports`,
      FLAGS.TEAM_LOGINS_PASS ? 'Team logins' : `${COMING_SOON}: Team logins`,
      FLAGS.CUSTOM_WF_PASS ? 'Custom workflows' : `${COMING_SOON}: Custom workflows`,
      'Priority support',
    ],
    cta: FLAGS.SECURITY_GATE_SIGNED ? 'Start 14-day free trial' : 'Book a setup call',
    ctaHref: FLAGS.SECURITY_GATE_SIGNED ? '/auth/register' : 'https://cal.com/trevorgreen',
    highlight: true,
    badge: 'Most popular',
  },
  {
    name: 'Professional',
    price: '$997',
    desc: 'Enterprise & multi-location operators',
    features: [
      'Unlimited locations',
      'Unlimited contacts',
      'Everything in Growth',
      'White-label ready',
      'API access',
      FLAGS.TEAM_LOGINS_PASS ? 'Sub-account management' : `${COMING_SOON}: Sub-account management`,
      'Dedicated account manager',
    ],
    cta: FLAGS.SECURITY_GATE_SIGNED ? 'Start 14-day free trial' : 'Book a setup call',
    ctaHref: FLAGS.SECURITY_GATE_SIGNED ? '/auth/register' : 'https://cal.com/trevorgreen',
    highlight: false,
    badge: null,
  },
];

export default function PricingPage() {
  return (
    <div style={{ background: BG, color: '#fff', fontFamily: "'Inter', system-ui, sans-serif" }}>
      <MarketingNav />

      {/* Header */}
      <section
        className="text-center py-24 px-6"
        style={{ borderBottom: `1px solid ${BORDER}`, background: `radial-gradient(ellipse at 50% -20%, #48280e, transparent 60%), ${BG}` }}
      >
        <p className="text-sm font-bold tracking-widest uppercase mb-4" style={{ color: ORANGE }}>Pricing</p>
        <h1 className="font-black text-4xl md:text-5xl text-white mb-5">
          One missed job pays for the month
        </h1>
        <p className="text-lg max-w-xl mx-auto" style={{ color: MUTED }}>
          {FLAGS.SECURITY_GATE_SIGNED
            ? 'Start with a 14-day free trial. No credit card required. Cancel anytime.'
            : 'Book a setup call to get started. No commitment until your Security Gate is cleared.'}
        </p>
      </section>

      {/* Plans */}
      <section className="max-w-6xl mx-auto px-6 py-24">
        <div className="grid md:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className="rounded-2xl p-8 relative flex flex-col"
              style={{
                background: plan.highlight ? `${ORANGE}08` : SURFACE,
                border: `1px solid ${plan.highlight ? ORANGE + '60' : BORDER}`,
              }}
            >
              {plan.badge && (
                <div
                  className="absolute -top-3.5 left-1/2 -translate-x-1/2 text-xs font-bold px-4 py-1.5 rounded-full whitespace-nowrap"
                  style={{ background: ORANGE, color: '#0B1220' }}
                >
                  {plan.badge}
                </div>
              )}

              <div className="mb-6">
                <h2 className="font-black text-white text-2xl mb-1">{plan.name}</h2>
                <p className="text-sm mb-4" style={{ color: MUTED }}>{plan.desc}</p>
                <div>
                  <span className="text-5xl font-black text-white">{plan.price}</span>
                  <span className="text-sm ml-1" style={{ color: MUTED }}>/month</span>
                </div>
                <p className="text-xs mt-1" style={{ color: '#64748b' }}>{FLAGS.SECURITY_GATE_SIGNED ? 'after 14-day free trial' : 'pricing locked at sign-up'}</p>
              </div>

              <ul className="space-y-3 mb-8 flex-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm" style={{ color: MUTED }}>
                    <CheckIcon />
                    {f}
                  </li>
                ))}
              </ul>

              <Link
                href={plan.ctaHref ?? '/auth/register'}
                className="block w-full text-center font-bold py-3.5 rounded-xl text-sm transition"
                style={
                  plan.highlight
                    ? { background: ORANGE, color: '#0B1220', boxShadow: '0 2px 16px #FF6A0040' }
                    : { border: `1px solid ${BORDER}`, color: '#fff', background: RAISED }
                }
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>

        {/* FAQ-style bullets */}
        <div className="mt-16 grid md:grid-cols-3 gap-8 text-sm">
          {[
            { q: FLAGS.SECURITY_GATE_SIGNED ? 'Free trial details' : 'Setup call', a: FLAGS.SECURITY_GATE_SIGNED ? '14 days, all features unlocked, no credit card required. We\'ll email you before it ends.' : 'Book a 20-minute setup call with Trevor. We\'ll configure Tara for your business and confirm the experience before you go live.' },
            { q: 'What counts as a contact?', a: 'Any lead that Tara has interacted with — a caller, a text, or an imported record. Inactive contacts don\'t count.' },
            { q: 'Can I change plans?', a: 'Yes, upgrade or downgrade anytime. Changes take effect at the start of your next billing period.' },
          ].map((item) => (
            <div key={item.q}>
              <p className="font-semibold text-white mb-2">{item.q}</p>
              <p style={{ color: MUTED }}>{item.a}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom CTA */}
      <section
        className="text-center py-16 px-6"
        style={{ background: SURFACE, borderTop: `1px solid ${BORDER}` }}
      >
        <h2 className="font-black text-3xl text-white mb-4">{FLAGS.SECURITY_GATE_SIGNED ? 'Start your free trial today' : 'Book your setup call today'}</h2>
        <p className="mb-8" style={{ color: MUTED }}>{FLAGS.SECURITY_GATE_SIGNED ? 'No credit card. No commitment. Just Tara — ready to work.' : '20 minutes. We configure Tara for your business. No commitment until you decide to go live.'}</p>
        <Link
          href={FLAGS.SECURITY_GATE_SIGNED ? '/auth/register' : 'https://cal.com/trevorgreen'}
          className="inline-block font-bold text-base px-8 py-4 rounded-xl"
          style={{ background: ORANGE, color: '#0B1220', boxShadow: '0 4px 24px #FF6A0040' }}
        >
          {FLAGS.SECURITY_GATE_SIGNED ? 'Start 14-day free trial' : 'Book a setup call'}
        </Link>
      </section>

      <MarketingFooter />
    </div>
  );
}
