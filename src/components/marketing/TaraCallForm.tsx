// DISABLED — Outbound AI call form is locked until:
//   1. Voice line passes Trevor's owner call
//   2. Trevor explicitly approves public-facing call trigger
// Do NOT re-enable without written approval. See FEHP-20261201-01.
// 'use client';

import { FormEvent, useState } from 'react';

const BORDER = '#2D3E56';
const SURFACE = '#111B2E';
const RAISED = '#1A263B';
const ORANGE = '#FF6A00';
const MUTED = '#94A3B8';

type Status = 'idle' | 'loading' | 'sent' | 'error';

export function TaraCallForm_DISABLED_DO_NOT_USE() {
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [err, setErr] = useState('');

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr('');
    setStatus('loading');

    // TODO (Gate 1 live): POST to /api/tara/call with { phone, name }
    // For now, simulate success after a brief delay
    await new Promise((r) => setTimeout(r, 1200));
    setStatus('sent');
  }

  if (status === 'sent') {
    return (
      <div
        className="rounded-2xl px-8 py-10 text-center"
        style={{ background: SURFACE, border: `1px solid ${BORDER}` }}
      >
        <div className="text-5xl mb-4">📞</div>
        <h3 className="font-black text-white text-xl mb-2">Tara is calling you now</h3>
        <p style={{ color: MUTED }} className="text-sm">
          Watch for a call from <strong className="text-white">(470) 934-3444</strong>. Tara will introduce herself as your AI employee.
        </p>
      </div>
    );
  }

  return (
    <div
      className="rounded-2xl px-8 py-10"
      style={{ background: SURFACE, border: `1px solid ${BORDER}` }}
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {/* Name */}
        <div>
          <label htmlFor="tara-name" className="block text-sm font-semibold text-white mb-2">
            Your first name
          </label>
          <input
            id="tara-name"
            type="text"
            required
            placeholder="e.g. Mike"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={status === 'loading'}
            className="w-full text-sm py-3 px-4 rounded-xl text-white placeholder:text-[#94A3B8] focus:outline-none focus:ring-1 disabled:opacity-50"
            style={{ background: '#0B1220', border: `1px solid ${BORDER}`, '--tw-ring-color': ORANGE } as React.CSSProperties}
          />
        </div>

        {/* Phone */}
        <div>
          <label htmlFor="tara-phone" className="block text-sm font-semibold text-white mb-2">
            Mobile phone number
          </label>
          <input
            id="tara-phone"
            type="tel"
            required
            pattern="[0-9+\-() ]{7,15}"
            placeholder="(555) 000-0000"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            disabled={status === 'loading'}
            className="w-full text-sm py-3 px-4 rounded-xl text-white placeholder:text-[#94A3B8] focus:outline-none focus:ring-1 disabled:opacity-50"
            style={{ background: '#0B1220', border: `1px solid ${BORDER}`, '--tw-ring-color': ORANGE } as React.CSSProperties}
          />
        </div>

        {/* TCPA Consent — required, non-negotiable */}
        <div
          className="rounded-xl p-4 text-xs leading-relaxed"
          style={{ background: RAISED, border: `1px solid ${BORDER}`, color: MUTED }}
        >
          <p>
            By submitting this form, I expressly consent to receive an automated call from ForgePipeline AI
            using an AI-generated voice at the phone number I provided. I understand I am speaking with an
            artificial intelligence employee, not a human. This consent is not a condition of any purchase.
            Message and data rates may apply.{' '}
            <strong className="text-white">Reply STOP to any text to opt out at any time.</strong>
          </p>
        </div>

        {err && (
          <p className="text-sm text-red-400" role="alert">{err}</p>
        )}

        <button
          type="submit"
          disabled={status === 'loading'}
          className="w-full font-bold text-sm py-4 rounded-xl transition disabled:opacity-60 disabled:cursor-not-allowed"
          style={{ background: ORANGE, color: '#0B1220', boxShadow: '0 4px 20px #FF6A0040' }}
        >
          {status === 'loading' ? 'Connecting to Tara…' : 'Have Tara call me now'}
        </button>
      </form>
    </div>
  );
}
