export const dynamic = 'force-dynamic';
// Stub — receives callback consent from Tara. Returns 200 always.
import { NextResponse } from 'next/server';
export async function POST() { return NextResponse.json({ ok: true }); }
