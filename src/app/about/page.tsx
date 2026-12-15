import type { Metadata } from 'next';
import Link from 'next/link';
import { MarketingNav } from '@/components/marketing/Nav';
import { MarketingFooter } from '@/components/marketing/Footer';

export const metadata: Metadata = {
  title: 'About — ForgePipeline AI',
  description: 'The story behind ForgePipeline AI and why Tara exists. Built by a business owner who spent 30+ years watching service businesses lose jobs to missed calls.',
};

const BG = '#0B1220';
const SURFACE = '#111B2E';
const RAISED = '#1A263B';
const BORDER = '#2D3E56';
const ORANGE = '#FF6A00';
const MUTED = '#94A3B8';

export default function AboutPage() {
  return (
    <div style={{ background: BG, color: '#fff', fontFamily: "'Inter', system-ui, sans-serif" }}>
      <MarketingNav />

      {/* Header */}
      <section
        className="text-center py-24 px-6"
        style={{
          borderBottom: `1px solid ${BORDER}`,
          background: `radial-gradient(ellipse at 50% -20%, #48280e, transparent 60%), ${BG}`,
        }}
      >
        <p className="text-sm font-bold tracking-widest uppercase mb-4" style={{ color: ORANGE }}>About</p>
        <h1 className="font-black text-4xl md:text-5xl text-white mb-5 max-w-3xl mx-auto">
          Built by a business owner who lost too many jobs to voicemail
        </h1>
      </section>

      {/* Founder story */}
      <section className="max-w-3xl mx-auto px-6 py-24">
        <div
          className="rounded-2xl p-10 mb-12"
          style={{ background: SURFACE, border: `1px solid ${BORDER}` }}
        >
          <div className="flex items-center gap-4 mb-8">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center font-black text-2xl shrink-0"
              style={{ background: `${ORANGE}20`, border: `1px solid ${ORANGE}40`, color: ORANGE }}
            >
              TG
            </div>
            <div>
              <p className="font-black text-white text-lg">Trevor Green</p>
              <p className="text-sm" style={{ color: MUTED }}>Founder, ForgePipeline AI</p>
            </div>
          </div>

          <div className="space-y-5 text-base leading-relaxed" style={{ color: MUTED }}>
            <p>
              I&apos;ve spent over 30 years running my own businesses. Fleet wraps, graphics, service-industry clients — I&apos;ve worked with hundreds of contractors and operators who built real businesses with their hands.
            </p>

            <p>
              And the one thing I watched happen over and over: they&apos;d miss a call. The phone rings while they&apos;re on a job. No one picks up. The customer calls the next contractor on their list — and that contractor gets the work.
            </p>

            <p>
              It&apos;s not a skills problem. It&apos;s a bandwidth problem. Great tradespeople lose jobs to lesser operators who happen to answer the phone. That always bothered me.
            </p>

            <p>
              When AI voice technology got good enough to hold a real conversation, I saw the solution: an AI employee who answers every call, qualifies every lead, and books every job — without you ever having to put down the caulk gun.
            </p>

            <p>
              That&apos;s Tara. She&apos;s the first member of your AI workforce.{' '}
              <strong className="text-white">And she&apos;s just the beginning.</strong>
            </p>
          </div>
        </div>

        {/* Vision teaser */}
        <div
          className="rounded-2xl p-8"
          style={{ background: `${ORANGE}08`, border: `1px solid ${ORANGE}30` }}
        >
          <p className="text-sm font-bold tracking-widest uppercase mb-4" style={{ color: ORANGE }}>What&apos;s next</p>
          <h2 className="font-black text-2xl text-white mb-4">
            Tara is the first member of your AI workforce. More AI employees are coming.
          </h2>
          <p className="text-base leading-relaxed" style={{ color: MUTED }}>
            We&apos;re building toward a future where every small service business has access to an AI workforce — employees who handle calls, texts, scheduling, follow-up, and customer service around the clock. Not a tool. Not a chatbot. A team.
          </p>
          <p className="text-sm mt-4" style={{ color: '#64748b' }}>
            For now, Tara is here and she&apos;s ready to work.
          </p>
        </div>

        {/* Values */}
        <div className="mt-12 grid sm:grid-cols-2 gap-6">
          {[
            {
              title: 'Honest about what Tara is',
              body: 'Tara always identifies herself as an AI employee. We built that in from day one — not because regulators required it, but because it\'s the right thing to do.',
            },
            {
              title: 'No hype about what we haven\'t built',
              body: 'We don\'t list unbuilt features as if they exist. What you see on this site is what you can use today.',
            },
            {
              title: 'Built for the trades',
              body: 'We designed Tara for the people who build, fix, and maintain our homes. Not for SaaS companies. Not for offices. For the people who work with their hands.',
            },
            {
              title: 'Privacy and consent first',
              body: 'Every call Tara makes starts with an AI disclosure. Every contact opted in. Our consent policy is published and applies to everything we do.',
            },
          ].map((v) => (
            <div
              key={v.title}
              className="rounded-xl p-6"
              style={{ background: SURFACE, border: `1px solid ${BORDER}` }}
            >
              <h3 className="font-bold text-white mb-2">{v.title}</h3>
              <p className="text-sm leading-relaxed" style={{ color: MUTED }}>{v.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 text-center">
          <Link
            href="https://cal.com/trevorgreen/30min"
            className="inline-block font-bold text-base px-8 py-4 rounded-xl"
            style={{ background: ORANGE, color: '#0B1220', boxShadow: '0 4px 24px #FF6A0040' }}
          >
            Start your 14-day free trial
          </Link>
          <p className="text-sm mt-3" style={{ color: '#64748b' }}>No credit card required</p>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
