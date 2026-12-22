export const dynamic = 'force-dynamic';
// ForgePipeline AI — GET /api/integrations
// Returns integration status.

import { NextResponse } from 'next/server';
import { requireOrg } from '@/lib/auth/requireOrg';

export async function GET() {
  const { orgUser, error } = await requireOrg();
  if (error) return error;

  const org = orgUser.organization;

  // Check which integrations are configured
  const integrations = [
    {
      id: 'google-calendar',
      name: 'Google Calendar',
      connected: !!(org as any).googleCalendarToken,
      lastSync: null,
    },
    {
      id: 'crm',
      name: 'CRM',
      connected: !!(org as any).crmApiKey,
      lastSync: null,
    },
    {
      id: 'twilio',
      name: 'Twilio / Phone',
      connected: !!(org as any).twilioPhoneNumber || !!process.env.TWILIO_ACCOUNT_SID,
      lastSync: null,
    },
    {
      id: 'zapier',
      name: 'Zapier',
      connected: false,
      lastSync: null,
    },
    {
      id: 'slack',
      name: 'Slack',
      connected: !!(org as any).slackWebhookUrl,
      lastSync: null,
    },
    {
      id: 'stripe',
      name: 'Stripe',
      connected: !!(org as any).stripeCustomerId || !!process.env.STRIPE_SECRET_KEY,
      lastSync: null,
    },
  ];

  return NextResponse.json({ integrations });
}
