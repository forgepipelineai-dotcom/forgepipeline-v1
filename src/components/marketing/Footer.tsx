import Link from 'next/link';

export function MarketingFooter() {
  return (
    <footer
      className="border-t border-[#2D3E56] py-12 px-6"
      style={{ background: '#0B1220' }}
      role="contentinfo"
      aria-label="Site footer"
    >
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-10">
        {/* Brand */}
        <div className="md:col-span-1">
          <p className="font-black text-white text-lg tracking-tight mb-2">ForgePipeline AI</p>
          <p className="text-[#94A3B8] text-sm leading-relaxed">
            Your AI employee for local service businesses. Never miss another lead.
          </p>
        </div>

        {/* Product */}
        <div>
          <p className="text-white font-semibold text-sm mb-4">Product</p>
          <ul className="space-y-3 text-sm text-[#94A3B8]">
            <li><Link href="/how-it-works" className="hover:text-white transition">How it works</Link></li>
            <li><Link href="/pricing" className="hover:text-white transition">Pricing</Link></li>
            <li><Link href="https://cal.com/trevorgreen/30min" className="hover:text-white transition">Start free trial</Link></li>
            <li><Link href="/auth/login" className="hover:text-white transition">Log in</Link></li>
          </ul>
        </div>

        {/* Company */}
        <div>
          <p className="text-white font-semibold text-sm mb-4">Company</p>
          <ul className="space-y-3 text-sm text-[#94A3B8]">
            <li><Link href="/about" className="hover:text-white transition">About</Link></li>
          </ul>
        </div>

        {/* Legal */}
        <div>
          <p className="text-white font-semibold text-sm mb-4">Legal</p>
          <ul className="space-y-3 text-sm text-[#94A3B8]">
            <li><Link href="/privacy-policy" className="hover:text-white transition">Privacy Policy</Link></li>
            <li><Link href="/terms-of-service" className="hover:text-white transition">Terms of Service</Link></li>
            <li><Link href="/consent-policy" className="hover:text-white transition">Consent & Opt-In Policy</Link></li>
            <li><Link href="/cookie-policy" className="hover:text-white transition">Cookie Policy</Link></li>
          </ul>
        </div>
      </div>

      <div className="max-w-7xl mx-auto mt-10 pt-6 border-t border-[#2D3E56] flex flex-col sm:flex-row items-center justify-between gap-4">
        <p className="text-[#94A3B8] text-sm">© 2026 ForgePipeline AI. All rights reserved.</p>
        <p className="text-[#94A3B8] text-xs text-center sm:text-right">
          Calls and texts from ForgePipeline are made by an AI employee.<br className="hidden sm:block" />
          Reply STOP to opt out at any time.
        </p>
      </div>
    </footer>
  );
}
