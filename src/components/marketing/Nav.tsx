'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

const links = [
  { href: '/how-it-works', label: 'How it works' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/about', label: 'About' },
];

export function MarketingNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header
      className="sticky top-0 z-50 border-b border-[#2D3E56]"
      style={{ background: 'rgba(11,18,32,0.95)', backdropFilter: 'blur(12px)' }}
    >
      <nav
        className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-4"
        aria-label="Main navigation"
      >
        {/* Logo */}
        <Link href="/" className="flex items-center gap-3 shrink-0" aria-label="ForgePipeline AI home">
          <Image src="/logo.png" alt="ForgePipeline AI" width={36} height={36} className="object-contain" priority />
          <span className="font-black text-white text-lg tracking-tight hidden sm:block">ForgePipeline AI</span>
        </Link>

        {/* Desktop links */}
        <div className="hidden md:flex items-center gap-8">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`text-sm font-medium transition ${
                pathname === l.href ? 'text-[#FF6A00]' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {l.label}
            </Link>
          ))}
        </div>

        {/* Auth CTAs */}
        <div className="hidden md:flex items-center gap-3">
          <Link
            href="/auth/login"
            className="text-sm text-[#94A3B8] hover:text-white transition font-medium"
          >
            Log in
          </Link>
          <Link
            href="https://cal.com/trevorgreen/30min"
            className="text-sm font-bold px-5 py-2 rounded-lg transition"
            style={{ background: '#FF6A00', color: '#0B1220', boxShadow: '0 2px 12px #FF6A0040' }}
          >
            Start free trial
          </Link>
        </div>

        {/* Mobile hamburger */}
        <button
          className="md:hidden text-[#94A3B8] p-2 hover:text-white transition"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
        >
          {open ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-6 h-6">
              <path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-6 h-6">
              <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </nav>

      {/* Mobile drawer */}
      {open && (
        <div className="md:hidden border-t border-[#2D3E56] px-6 py-5 space-y-4" style={{ background: '#0B1220' }}>
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className={`block text-base font-medium transition ${
                pathname === l.href ? 'text-[#FF6A00]' : 'text-[#94A3B8]'
              }`}
            >
              {l.label}
            </Link>
          ))}
          <div className="pt-2 border-t border-[#2D3E56] flex flex-col gap-3">
            <Link href="/auth/login" onClick={() => setOpen(false)} className="text-base text-[#94A3B8]">Log in</Link>
            <Link
              href="https://cal.com/trevorgreen/30min"
              onClick={() => setOpen(false)}
              className="text-center font-bold py-3 rounded-lg text-sm"
              style={{ background: '#FF6A00', color: '#0B1220' }}
            >
              Start 14-day free trial
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
