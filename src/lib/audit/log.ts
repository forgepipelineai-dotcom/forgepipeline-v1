// ForgePipeline AI — Audit Log helper
// Write a record to audit_logs. Non-fatal: errors are logged to console only.
// Security Gate: Dec 22

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/client';

export interface AuditEntry {
  organizationId: string;
  actorId?: string;
  actorEmail?: string;
  action: string;      // price.created | price.retired | approval.approved | approval.denied | settings.changed | login.success | member.added
  resource?: string;   // price | approval | setting | member
  resourceId?: string;
  description: string; // human-readable: "Owner approved discount request from Mike Sellers"
  meta?: Record<string, unknown>;
}

export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        organizationId: entry.organizationId,
        actorId: entry.actorId ?? null,
        actorEmail: entry.actorEmail ?? null,
        action: entry.action,
        resource: entry.resource ?? null,
        resourceId: entry.resourceId ?? null,
        description: entry.description,
        meta: entry.meta !== undefined ? (entry.meta as Prisma.InputJsonValue) : Prisma.DbNull,
      },
    });
  } catch (err) {
    // Non-fatal — audit log failure must never break the main operation
    console.error('[audit] write failed (non-fatal):', err);
  }
}
