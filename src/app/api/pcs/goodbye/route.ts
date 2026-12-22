export const dynamic = 'force-dynamic';
// Stub — receives mark_goodbye from Tara before clean hangup. Returns 200 always.
import { NextResponse } from 'next/server';
export async function POST() { return NextResponse.json({ ok: true }); }
