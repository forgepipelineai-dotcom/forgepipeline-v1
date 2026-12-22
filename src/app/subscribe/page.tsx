'use client';
import { useState } from 'react';

export default function SubscribePage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleStart = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/billing/setup-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId: 'SESSION' }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else setError(data.error ?? 'Something went wrong');
    } catch {
      setError('Could not connect. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0B1321', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div style={{ maxWidth: 480, width: '100%', padding: '48px 32px', background: '#111c2e', borderRadius: 16, border: '1px solid #1e2d44', textAlign: 'center' }}>
        <div style={{ color: '#B87333', fontWeight: 700, fontSize: 13, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 8 }}>ForgePipeline AI</div>
        <h1 style={{ color: '#fff', fontSize: 28, fontWeight: 700, marginBottom: 32 }}>Founding Member Rate</h1>

        <div style={{ background: '#0d1826', borderRadius: 12, padding: '24px 20px', marginBottom: 32, border: '1px solid #1e2d44' }}>
          <p style={{ color: '#fff', fontSize: 22, fontWeight: 700, margin: '0 0 8px' }}>No charge today.</p>
          <p style={{ color: '#94a3b8', fontSize: 15, lineHeight: 1.6, margin: '0 0 16px' }}>
            Your 14 free days start when Tara goes live.<br />
            Then <strong style={{ color: '#fff' }}>$197/month</strong>, locked for 12 months.
          </p>
          <p style={{ color: '#64748b', fontSize: 13 }}>Regularly $297/month. Cancel anytime.</p>
        </div>

        <ul style={{ textAlign: 'left', color: '#94a3b8', fontSize: 14, lineHeight: 1.9, marginBottom: 32, paddingLeft: 20 }}>
          <li>Tara answers the calls you miss, day or night</li>
          <li>Every lead sent to you right after the call</li>
          <li>Done-for-you setup (~48 hours)</li>
          <li>500 included minutes/month · $0.25/min after that</li>
          <li>Rate locked for 12 months</li>
        </ul>

        <button
          onClick={handleStart}
          disabled={loading}
          style={{ width: '100%', padding: '16px 24px', background: '#B87333', color: '#fff', fontWeight: 700, fontSize: 16, border: 'none', borderRadius: 8, cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1 }}
        >
          {loading ? 'Redirecting…' : 'Secure your Founding rate →'}
        </button>

        {error && <p style={{ color: '#f87171', marginTop: 12, fontSize: 14 }}>{error}</p>}

        <p style={{ color: '#475569', fontSize: 12, marginTop: 20, lineHeight: 1.6 }}>
          We collect your payment method now to hold your rate.<br />
          You won't be charged until Tara goes live on your account.
        </p>
      </div>
    </main>
  );
}
