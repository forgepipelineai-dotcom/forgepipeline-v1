// ForgePipeline AI - Auth Middleware
// Protects /dashboard and /onboarding routes.
// Fix 2026-12-29: redirect to /auth/login (owner login), not /portal/login (customer portal).
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PROTECTED_PATHS = ['/dashboard', '/onboarding'];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Check if the path needs protection
  const isProtected = PROTECTED_PATHS.some(p => pathname.startsWith(p));
  if (!isProtected) return NextResponse.next();

  // Dev screenshot bypass: skip auth when SCREENSHOT_MODE is set
  if (process.env.SCREENSHOT_MODE === '1') {
    return NextResponse.next();
  }

  // Pass response through so the middleware client can refresh/write auth cookies.
  // This is critical for the invite-link flow: the callback sets a session cookie
  // and immediately redirects to /onboarding. Without passing the response through,
  // the cookie update may not be visible to getSession() below.
  const response = NextResponse.next();
  const supabase = createMiddlewareClient({ req: request, res: response });
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    // Redirect to the OWNER login (/auth/login → OnboardingPageClient / dashboard).
    // Do NOT redirect to /portal/login which is the customer-facing portal.
    const loginUrl = new URL('/auth/owner-login', request.url);
    loginUrl.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: ['/dashboard/:path*', '/onboarding'],
};
