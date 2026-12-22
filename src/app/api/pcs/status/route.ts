export const dynamic = 'force-dynamic';
// Twilio StatusCallback for PCS numbers.
import { NextResponse } from 'next/server';
export async function POST() { return new NextResponse('', { status: 204 }); }
