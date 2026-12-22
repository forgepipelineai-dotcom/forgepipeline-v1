export const dynamic = 'force-dynamic';
// ForgePipeline AI — Quick 3T Recent Leads
// GET /api/3t/recent?limit=20&status=...
// Returns the last N leads from the raw leads table where source='3t'
// Admin-only: requireOrg() + OWNER role

import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';
import { requireOrg } from '@/lib/auth/requireOrg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export interface Recent3TLead {
  id: string;
  phone_e164: string;
  name: string | null;
  trade: string | null;
  status: string;
  created_at: string;
}

export async function GET(req: NextRequest) {
  const { orgUser, error } = await requireOrg();
  if (error) return error;
  if (orgUser.role !== 'OWNER') {
    return NextResponse.json({ error: 'Admin only' }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10)));
  const statusFilter = searchParams.get('status'); // optional

  const client = await pool.connect();
  try {
    let query = `
      SELECT id, phone_e164, name, trade, status, created_at
      FROM leads
      WHERE source = '3t'
    `;
    const params: (string | number)[] = [];

    if (statusFilter) {
      params.push(statusFilter);
      query += ` AND status = $${params.length}`;
    }

    query += ` ORDER BY created_at DESC LIMIT $${params.length + 1}`;
    params.push(limit);

    const result = await client.query(query, params);
    return NextResponse.json({ leads: result.rows as Recent3TLead[] });
  } finally {
    client.release();
  }
}
