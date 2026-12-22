// Shared route config: force all API routes to be dynamic (no static pre-render).
// API routes that use cookies/auth cannot be statically generated.
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
