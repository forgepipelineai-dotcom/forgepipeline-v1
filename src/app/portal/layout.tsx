// ForgePipeline AI — Portal Layout
// PWA-ready layout for client-facing mobile portal

import type { Metadata, Viewport } from 'next';

// STAGING ONLY: noindex prevents search engines from indexing the portal
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: 'ForgePipeline AI Portal',
  description: 'Your leads, calls, and pipeline — at a glance.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'ForgePipeline',
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: '/icon-192.png',
    apple: '/icon-192.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#F97316',
  viewportFit: 'cover',
};

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <link
        rel="preconnect"
        href="https://fonts.googleapis.com"
      />
      <link
        rel="preconnect"
        href="https://fonts.gstatic.com"
        crossOrigin="anonymous"
      />
      <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Manrope:wght@700;800&display=swap"
        rel="stylesheet"
      />
      {children}
    </>
  );
}
