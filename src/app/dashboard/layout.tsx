// ForgePipeline AI — Dashboard Layout with mobile hamburger menu
'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect, useCallback } from 'react';
import { TourManager } from '@/components/TourManager';
import { FeedbackButton } from '@/components/FeedbackButton';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

const NAV = [
  { href: '/dashboard', label: 'Dashboard', icon: IconDashboard, exact: true },
  { href: '/dashboard/calls', label: 'Calls', icon: IconPhone, tourAttr: 'nav-calls' },
  { href: '/dashboard/messages', label: 'Messages', icon: IconMessages },
  { href: '/dashboard/leads', label: 'Leads & Pipeline', icon: IconLeads },
  { href: '/dashboard/quick-3t', label: 'Quick 3T', icon: IconLightning },
  { href: '/dashboard/appointments', label: 'Appointments', icon: IconCalendar },
  { href: '/dashboard/settings', label: 'Tara Settings', icon: IconSettings, tourAttr: 'nav-settings' },
  { href: '/dashboard/m1', label: 'Approved Prices', icon: IconPriceTag },
  { href: '/dashboard/approvals', label: 'Approvals', icon: IconApprovals, tourAttr: 'nav-approvals' },
  { href: '/dashboard/audit', label: 'Audit Log', icon: IconAudit },
  { href: '/dashboard/analytics', label: 'Analytics & ROI', icon: IconChart },
  { href: '/dashboard/billing', label: 'Billing & Plan', icon: IconBilling },
  { href: '/dashboard/integrations', label: 'Integrations', icon: IconLayers },
  { href: '/dashboard/team', label: 'Team & Notifications', icon: IconUsers },
  { href: '/dashboard/help', label: 'Help & Onboarding', icon: IconHelp, tourAttr: 'nav-help' },
];

function IconDashboard() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>;
}
function IconMessages() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>;
}
function IconPhone() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M5.5 4h3l1.5 4-2 1.5c1 2 3 4 5 5L14.5 12l4 1.5v3c0 1-1 2-2 2C7 20 4 7 4 5.5 4 4.5 5 4 5.5 4z"/></svg>;
}
function IconLeads() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="9" cy="7" r="4"/><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"/><path d="M16 3.13a4 4 0 0 1 0 7.75M21 21v-2a4 4 0 0 0-3-3.87"/></svg>;
}
function IconSettings() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>;
}
function IconBilling() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h2m4 0h4"/></svg>;
}
function IconPriceTag() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>;
}
function IconApprovals() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>;
}
function IconAudit() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>;
}
function IconCalendar() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18M8 2v4M16 2v4"/></svg>;
}
function IconChart() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M3 21h18M5 18v-6M11 18V7M17 18V3"/></svg>;
}
function IconLayers() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M3 7l9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5"/></svg>;
}
function IconUsers() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="9" cy="7" r="4"/><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M16 3.13a4 4 0 0 1 0 7.75M21 21v-2a4 4 0 0 0-3-3.87"/></svg>;
}
function IconLightning() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>;
}
function IconHelp() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/></svg>;
}
function IconLogOut() {
  return <svg width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>;
}
function ForgeLogo() {
  return <svg viewBox="0 0 36 36" width={28} height={28} fill="none" aria-hidden><rect width="36" height="36" rx="8" fill="#B87333"/><text x="7" y="26" fontFamily="system-ui,-apple-system,sans-serif" fontWeight="900" fontSize="18" fill="#0B0D10">FP</text></svg>;
}
function IconHamburger() {
  return <svg width={22} height={22} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>;
}
function IconClose() {
  return <svg width={22} height={22} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>;
}

function NavLinks({ onNav }: { onNav?: () => void }) {
  const pathname = usePathname();
  return (
    <nav style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '0 8px', flex: 1 }}>
      {NAV.map(({ href, label, icon: Icon, exact, tourAttr }) => {
        const active = exact ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNav}
            data-tour={tourAttr}
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '11px 12px', borderRadius: 10, textDecoration: 'none',
              fontSize: 15, fontWeight: active ? 600 : 400,
              color: active ? '#F9FAFB' : '#6B7280',
              background: active ? '#13161C' : 'transparent',
              transition: 'all 0.15s',
              minHeight: 44, // accessible tap target
            }}
          >
            <span style={{ color: active ? '#B87333' : 'currentColor', display: 'flex' }}>
              <Icon />
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const router = useRouter();

  const handleLogout = useCallback(async () => {
    setAvatarMenuOpen(false);
    setMenuOpen(false);
    const supabase = getSupabaseBrowserClient();
    await supabase.auth.signOut();
    // replace() removes /dashboard from history — Back won't return to portal
    router.replace('/auth/owner-login');
  }, [router]);

  // Close menu on route change
  const pathname = usePathname();
  useEffect(() => { setMenuOpen(false); }, [pathname]);

  // Prevent body scroll when menu open
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.style.overflow = menuOpen ? 'hidden' : '';
    }
    return () => { if (typeof document !== 'undefined') document.body.style.overflow = ''; };
  }, [menuOpen]);

  return (
    <TourManager>
    <div style={{
      display: 'flex', minHeight: '100vh', background: '#0B0D10',
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif", color: '#F9FAFB',
    }}>
      <a href="#main-content" className="sr-only focus:not-sr-only">Skip to main content</a>

      {/* ── DESKTOP SIDEBAR (hidden on mobile) ── */}
      <aside style={{
        width: 220, minHeight: '100vh', background: '#0B0D10',
        borderRight: '1px solid #1E2229', display: 'flex', flexDirection: 'column',
        padding: '0 0 24px', position: 'sticky', top: 0, height: '100vh',
        overflowY: 'auto', flexShrink: 0,
      }}
        className="desktop-sidebar"
      >
        <div style={{ padding: '20px 16px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <ForgeLogo />
          <div>
            <div style={{ color: '#F9FAFB', fontWeight: 700, fontSize: 14, lineHeight: 1.2 }}>ForgePipeline</div>
            <div style={{ color: '#B87333', fontWeight: 600, fontSize: 11, letterSpacing: '0.08em' }}>AI PORTAL</div>
          </div>
        </div>
        <div style={{ height: 1, background: '#1E2229', margin: '0 16px 16px' }} />
        <NavLinks />
        <div style={{ padding: '12px 16px 0', borderTop: '1px solid #1E2229', marginTop: 'auto' }}>
          <div style={{ fontSize: 12, color: '#4B5563' }}>ForgePipeline AI © 2026</div>
        </div>
      </aside>

      {/* ── MOBILE OVERLAY SIDEBAR ── */}
      {menuOpen && (
        <div
          onClick={() => setMenuOpen(false)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)',
            zIndex: 40, display: 'none',
          }}
          className="mobile-overlay"
          aria-hidden="true"
        />
      )}
      <aside
        style={{
          position: 'fixed', top: 0, left: 0, bottom: 0, width: 260,
          background: '#0B0D10', borderRight: '1px solid #1E2229',
          display: 'flex', flexDirection: 'column', padding: '0 0 24px',
          zIndex: 50, overflowY: 'auto',
          transform: menuOpen ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 0.25s cubic-bezier(0.4,0,0.2,1)',
        }}
        className="mobile-sidebar"
        aria-label="Navigation menu"
        aria-hidden={!menuOpen}
      >
        <div style={{ padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ForgeLogo />
            <div>
              <div style={{ color: '#F9FAFB', fontWeight: 700, fontSize: 14 }}>ForgePipeline</div>
              <div style={{ color: '#B87333', fontWeight: 600, fontSize: 11, letterSpacing: '0.08em' }}>AI PORTAL</div>
            </div>
          </div>
          <button
            onClick={() => setMenuOpen(false)}
            style={{ background: 'none', border: 'none', color: '#6B7280', cursor: 'pointer', padding: 6 }}
            aria-label="Close menu"
          >
            <IconClose />
          </button>
        </div>
        <div style={{ height: 1, background: '#1E2229', margin: '0 16px 12px' }} />
        <NavLinks onNav={() => setMenuOpen(false)} />
        {/* Mobile logout — bottom of nav, above copyright */}
        <div style={{ padding: '12px 16px 0', borderTop: '1px solid #1E2229', marginTop: 'auto' }}>
          <button
            onClick={handleLogout}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 10,
              padding: '11px 12px', borderRadius: 10, background: 'none',
              border: 'none', color: '#6B7280', cursor: 'pointer', fontSize: 15,
              marginBottom: 8, minHeight: 44, textAlign: 'left',
            }}
          >
            <span style={{ display: 'flex' }}><IconLogOut /></span>
            Log out
          </button>
          <div style={{ fontSize: 12, color: '#4B5563' }}>ForgePipeline AI © 2026</div>
        </div>
      </aside>

      {/* ── MAIN AREA ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <header style={{
          height: 56, borderBottom: '1px solid #1E2229',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 16px 0 16px', background: '#0B0D10',
          position: 'sticky', top: 0, zIndex: 10,
        }}>
          {/* Hamburger — only visible on mobile */}
          <button
            onClick={() => setMenuOpen(true)}
            style={{
              background: 'none', border: 'none', color: '#9CA3AF',
              cursor: 'pointer', padding: '6px', display: 'none',
              alignItems: 'center', justifyContent: 'center',
              borderRadius: 8, minWidth: 40, minHeight: 40,
            }}
            className="hamburger-btn"
            aria-label="Open menu"
            aria-expanded={menuOpen}
          >
            <IconHamburger />
          </button>

          <div style={{ fontSize: 13, color: '#6B7280' }} className="app-url-label">
            app.forgepipelineai.com
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={() => (window as Window & { fpStartTour?: () => void }).fpStartTour?.()}
              data-tour="tour-btn"
              style={{
                background: 'none',
                border: '1px solid #B87333',
                borderRadius: 8,
                padding: '6px 12px',
                color: '#B87333',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s',
              }}
              title="Take the guided tour"
            >
              Tour
            </button>

            {/* Desktop account menu — avatar → dropdown → Log out */}
            <div style={{ position: 'relative' }}>
              {avatarMenuOpen && (
                <div
                  onClick={() => setAvatarMenuOpen(false)}
                  style={{ position: 'fixed', inset: 0, zIndex: 19 }}
                  aria-hidden="true"
                />
              )}
              <button
                onClick={() => setAvatarMenuOpen(v => !v)}
                aria-label="Account menu"
                aria-expanded={avatarMenuOpen}
                aria-haspopup="true"
                style={{
                  width: 32, height: 32, borderRadius: '50%', background: '#13161C',
                  border: `1px solid ${avatarMenuOpen ? '#B87333' : '#1E2229'}`,
                  display: 'flex', alignItems: 'center',
                  justifyContent: 'center', fontSize: 12, fontWeight: 600,
                  color: '#B87333', cursor: 'pointer', position: 'relative', zIndex: 20,
                  transition: 'border-color 0.15s',
                }}
              >
                A
              </button>
              {avatarMenuOpen && (
                <div style={{
                  position: 'absolute', top: 'calc(100% + 8px)', right: 0,
                  background: '#13161C', border: '1px solid #1E2229',
                  borderRadius: 10, minWidth: 140, zIndex: 20, overflow: 'hidden',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
                }}>
                  <button
                    onClick={handleLogout}
                    style={{
                      width: '100%', textAlign: 'left', padding: '10px 14px',
                      background: 'none', border: 'none', color: '#F9FAFB',
                      fontSize: 14, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: 8,
                    }}
                    onMouseEnter={e => (e.currentTarget.style.background = '#1E2229')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'none')}
                  >
                    <span style={{ color: '#6B7280', display: 'flex' }}><IconLogOut /></span>
                    Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main id="main-content" style={{ flex: 1, padding: '24px 16px', overflowX: 'hidden' }}>
          {children}
        </main>
      </div>
      <FeedbackButton />

      {/* ── RESPONSIVE CSS ── */}
      <style>{`
        @media (max-width: 767px) {
          .desktop-sidebar { display: none !important; }
          .hamburger-btn   { display: flex !important; }
          .mobile-sidebar  { display: flex !important; }
          .mobile-overlay  { display: block !important; }
          .app-url-label   { display: none; }
        }
        @media (min-width: 768px) {
          .mobile-sidebar  { display: none !important; }
          .mobile-overlay  { display: none !important; }
          .hamburger-btn   { display: none !important; }
        }
        * { -webkit-tap-highlight-color: transparent; }
      `}</style>
    </div>
    </TourManager>
  );
}
