import type { Metadata } from 'next';
import Link from 'next/link';
import { MarketingNav } from '@/components/marketing/Nav';
import { MarketingFooter } from '@/components/marketing/Footer';

export const metadata: Metadata = {
  title: 'How It Works — ForgePipeline AI',
  description: 'See exactly how Tara, your AI employee, answers calls, qualifies roofing leads, and books jobs — 24/7.',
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

export default function HowItWorksPage() {
  return (
    <div style={{ background: BG, color: '#fff', fontFamily: "'Inter', system-ui, sans-serif" }}>
      <MarketingNav />

      {/* Header */}
      <section
        className="text-center py-24 px-6"
        style={{ borderBottom: `1px solid ${BORDER}`, background: `radial-gradient(ellipse at 50% -20%, #48280e, transparent 60%), ${BG}` }}
      >
        <p className="text-sm font-bold tracking-widest uppercase mb-4" style={{ color: ORANGE }}>How it works</p>
        <h1 className="font-black text-4xl md:text-5xl text-white mb-5 max-w-3xl mx-auto">
          Tara works while you&apos;re on the roof
        </h1>
        <p className="text-lg max-w-2xl mx-auto" style={{ color: MUTED }}>
          Three steps from missed call to booked job. No voicemail. No missed opportunities. No extra staff.
        </p>
      </section>

      {/* 3 Steps — detailed */}
      <section className="max-w-4xl mx-auto px-6 py-24">
        <div className="space-y-16">
          {[
            {
              step: '01',
              title: 'Customer calls your number',
              body: `When a homeowner needs a new roof — after a storm, when their shingles are curling, or when they finally decide it's time — they call the first contractor who seems reliable. That's often whoever answers fastest.\n\nWith Tara, you always answer fastest. She picks up the call instantly, identifies herself as your AI employee, and immediately begins helping the caller. No hold music. No "please leave a message." Just a professional, helpful voice representing your business.`,
              details: ['Answers in under 3 seconds', 'Introduces herself as an AI employee (required by law)', 'Collects the caller\'s name and job details immediately'],
            },
            {
              step: '02',
              title: 'Tara qualifies the lead',
              body: `Not every call is a great job. Tara knows the difference. She asks the right questions in a natural conversation — job type, roof age, storm damage vs. normal wear, timeframe, and whether the homeowner or a property manager is calling.\n\nHot leads — urgent repairs, insurance claims, full replacements — get flagged to you immediately via text summary. Cooler leads get a follow-up sequence so they don\'t fall through the cracks.`,
              details: ['Asks qualifying questions naturally', 'Scores leads by urgency and job type', 'Sends you a text summary in real time', 'Follows up cold leads automatically'],
            },
            {
              step: '03',
              title: 'Job is booked, you get the summary',
              body: `Tara books the estimate appointment, sends a confirmation text to the homeowner, and delivers a complete lead summary to you — name, job type, address, what they said, and what Tara told them.\n\nYou show up to the estimate already knowing what you\'re walking into. The job is effectively already sold.`,
              details: ['Books appointments on your schedule', 'Sends confirmation texts to the homeowner', 'Delivers a full lead summary to you', 'Syncs to your CRM (GoHighLevel on Growth plan)'],
            },
          ].map((s) => (
            <div
              key={s.step}
              className="grid md:grid-cols-[auto,1fr] gap-8 items-start"
            >
              {/* Step number */}
              <div
                className="text-6xl font-black hidden md:block select-none"
                style={{ color: ORANGE, opacity: 0.25, minWidth: '4rem', textAlign: 'right', lineHeight: 1 }}
                aria-hidden
              >
                {s.step}
              </div>

              {/* Content */}
              <div
                className="rounded-2xl p-8"
                style={{ background: SURFACE, border: `1px solid ${BORDER}` }}
              >
                <div
                  className="inline-block text-xs font-bold tracking-widest uppercase mb-3 md:hidden"
                  style={{ color: ORANGE }}
                >
                  Step {s.step}
                </div>
                <h2 className="font-black text-2xl text-white mb-5">{s.title}</h2>
                {s.body.split('\n\n').map((para, i) => (
                  <p key={i} className="text-base leading-relaxed mb-4 last:mb-0" style={{ color: MUTED }}>
                    {para}
                  </p>
                ))}
                <ul className="mt-6 space-y-2">
                  {s.details.map((d) => (
                    <li key={d} className="flex items-center gap-2 text-sm" style={{ color: '#e2e8f0' }}>
                      <CheckIcon />
                      {d}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section
        className="text-center py-20 px-6"
        style={{ background: SURFACE, borderTop: `1px solid ${BORDER}`, borderBottom: `1px solid ${BORDER}` }}
      >
        <h2 className="font-black text-3xl text-white mb-4">Ready to never miss a lead again?</h2>
        <p className="mb-8" style={{ color: MUTED }}>14-day free trial. Setup in under 48 hours. Cancel anytime.</p>
        <Link
          href="https://cal.com/trevorgreen/30min"
          className="inline-block font-bold text-base px-8 py-4 rounded-xl"
          style={{ background: ORANGE, color: '#0B1220', boxShadow: '0 4px 24px #FF6A0040' }}
        >
          Start 14-day free trial
        </Link>
      </section>

      <MarketingFooter />
    </div>
  );
}
