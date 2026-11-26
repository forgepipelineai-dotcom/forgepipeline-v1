// ForgePipeline AI — Dashboard Layout (ChatGPT reference design)
import type { Metadata } from 'next';
import Link from 'next/link';
import s from './dashboard.module.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://forgepipelineai.com'),
  title: 'Dashboard — ForgePipeline AI',
  description: 'Your ForgePipeline AI command center — leads, pipeline, AI activity.',
  robots: { index: false, follow: false },
};

// Inline SVG forge mark (matches mock)
function ForgeMark() {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" width={24} height={24} aria-hidden>
      <path d="M5 5h22v6H12v4h11l-5 6h-6v6H5z" />
      <path d="m25 14 4 4-8 9h-6z" opacity={0.65} />
    </svg>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ background: 'var(--bg, #0B1321)', color: 'var(--text, #fff)', minHeight: '100vh', fontFamily: 'system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif' }}>
      <a href="#main-content" className="sr-only focus:not-sr-only">Skip to main content</a>

      {/* NAV */}
      <header className={s.navWrap} role="banner">
        <nav className={s.nav} aria-label="Dashboard navigation">
          <Link href="/dashboard" className={s.brand}>
            <span className={s.mark}><ForgeMark /></span>
            ForgePipeline <b className={s.brandCopper}>AI</b>
          </Link>

          <div className={s.links}>
            <Link href="/dashboard" className={`${s.link} ${s.linkActive}`}>Overview</Link>
            <Link href="/dashboard/leads" className={s.link}>Leads</Link>
            <Link href="/dashboard" className={s.link}>Calls</Link>
            <Link href="/dashboard" className={s.link}>SMS</Link>
            <Link href="/onboarding" className={s.link}>Settings</Link>
          </div>

          <div className={s.account}>
            <span className={s.orgBadge}>Forge Pipeline LLC</span>
            <span className={s.avatar} aria-label="Account: Trevor Green">TG</span>
          </div>
        </nav>
      </header>

      {/* MAIN */}
      <main id="main-content" role="main">
        {children}
      </main>

      {/* FOOTER */}
      <footer className={s.footer} role="contentinfo">
        <span>ForgePipeline AI © 2026 — All rights reserved.</span>
        <span className={s.footerDemo}>FORGE / AI EMPLOYEE PLATFORM</span>
      </footer>
    </div>
  );
}
