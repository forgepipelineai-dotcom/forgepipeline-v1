export const dynamic = 'force-dynamic';
// /api/admin/backfill-calls — REMOVED from HTTP surface
// Backfill is now a local script: scripts/backfill-el-calls.ts
// Run locally with the DB service key from Keychain, never via HTTP.
// This file returns 404 to ALL callers — do not add auth guards here
// (presenting any auth surface would reveal the endpoint exists).
import { NextResponse } from 'next/server';
export async function GET() { return NextResponse.json(null, { status: 404 }); }
export async function POST() { return NextResponse.json(null, { status: 404 }); }
