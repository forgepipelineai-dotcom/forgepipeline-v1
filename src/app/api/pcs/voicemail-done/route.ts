export const dynamic = 'force-dynamic';
// Twilio <Record action> callback — silent acknowledgement
import { NextResponse } from 'next/server';
export async function POST() {
  return new NextResponse('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', {
    headers: { 'Content-Type': 'text/xml' },
  });
}
