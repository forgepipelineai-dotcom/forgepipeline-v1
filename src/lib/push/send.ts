// ForgePipeline AI — Server-side push notification sender

import * as webpush from 'web-push';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

let vapidInitialized = false;
function ensureVapid() {
  if (vapidInitialized) return;
  if (!process.env.VAPID_EMAIL || !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
    throw new Error('[Push] VAPID env vars not configured');
  }
  webpush.setVapidDetails(
    process.env.VAPID_EMAIL,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
  vapidInitialized = true;
}

export async function sendPushToOrg(
  orgId: string,
  notification: { title: string; body: string; url?: string }
): Promise<void> {
  ensureVapid();
  const result = await pool.query(
    `SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE "organizationId" = $1`,
    [orgId]
  );

  const staleEndpoints: string[] = [];

  await Promise.allSettled(
    result.rows.map(async (row) => {
      const sub = {
        endpoint: row.endpoint,
        keys: { p256dh: row.p256dh, auth: row.auth },
      };

      try {
        await webpush.sendNotification(sub, JSON.stringify(notification));
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number }).statusCode;
        if (statusCode === 410 || statusCode === 404) {
          // Subscription expired or unregistered — remove it
          staleEndpoints.push(row.endpoint);
        } else {
          console.error('[Push] sendNotification failed:', err);
        }
      }
    })
  );

  if (staleEndpoints.length > 0) {
    await pool.query(
      `DELETE FROM push_subscriptions WHERE endpoint = ANY($1::TEXT[])`,
      [staleEndpoints]
    );
  }
}
