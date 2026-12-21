'use client';
// ForgePipeline AI — Persistent Feedback Button + Modal

import { useState, useCallback } from 'react';
import { usePathname } from 'next/navigation';

export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [includeScreenshot, setIncludeScreenshot] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const pathname = usePathname();

  const handleSubmit = useCallback(async () => {
    if (!message.trim()) return;
    setSubmitting(true);
    setError('');

    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: message.trim(),
          page_url: window.location.href,
          include_screenshot: includeScreenshot,
        }),
      });

      if (!res.ok) {
        const data = await res.json() as { error?: string };
        setError(data.error ?? 'Failed to submit. Please try again.');
        return;
      }

      setSubmitted(true);
      setTimeout(() => {
        setOpen(false);
        setSubmitted(false);
        setMessage('');
        setIncludeScreenshot(false);
      }, 2000);
    } catch {
      setError('Failed to submit. Please check your connection.');
    } finally {
      setSubmitting(false);
    }
  }, [message, includeScreenshot]);

  // Don't render outside dashboard
  if (!pathname?.startsWith('/dashboard')) return null;

  return (
    <>
      {/* Floating feedback button */}
      <button
        onClick={() => setOpen(true)}
        aria-label="Leave feedback"
        style={{
          position: 'fixed',
          bottom: 24,
          right: 24,
          zIndex: 500,
          background: '#B87333',
          color: '#0B0D10',
          border: 'none',
          borderRadius: 24,
          padding: '10px 18px',
          fontSize: 13,
          fontWeight: 700,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          boxShadow: '0 4px 16px rgba(184,115,51,0.4)',
          transition: 'transform 0.15s, box-shadow 0.15s',
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(-2px)';
          (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 6px 24px rgba(184,115,51,0.5)';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(0)';
          (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 4px 16px rgba(184,115,51,0.4)';
        }}
      >
        <span style={{ fontSize: 15 }}>💬</span>
        Feedback
      </button>

      {/* Modal backdrop */}
      {open && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          }}
        >
          <div
            style={{
              background: '#13161C',
              border: '1px solid #1E2229',
              borderRadius: 20,
              padding: '32px 28px',
              maxWidth: 440,
              width: '100%',
              boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
            }}
          >
            {submitted ? (
              <div style={{ textAlign: 'center', padding: '12px 0' }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
                <p style={{ margin: 0, fontWeight: 700, color: '#F9FAFB', fontSize: 16 }}>
                  Feedback sent!
                </p>
                <p style={{ margin: '8px 0 0', color: '#9CA3AF', fontSize: 13 }}>
                  Thank you — this helps us improve Tara.
                </p>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#F9FAFB' }}>
                    💬 Leave feedback
                  </h2>
                  <button
                    onClick={() => setOpen(false)}
                    style={{ background: 'none', border: 'none', color: '#6B7280', cursor: 'pointer', fontSize: 20, lineHeight: 1, padding: 4 }}
                    aria-label="Close"
                  >
                    ×
                  </button>
                </div>

                <label style={{ display: 'block', fontSize: 13, color: '#9CA3AF', marginBottom: 8 }}>
                  What&apos;s on your mind?
                </label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Something confusing? Something missing? Tell us."
                  rows={5}
                  style={{
                    width: '100%',
                    background: '#0B0D10',
                    border: '1px solid #1E2229',
                    borderRadius: 10,
                    padding: '12px 14px',
                    color: '#F9FAFB',
                    fontSize: 14,
                    lineHeight: 1.6,
                    resize: 'vertical',
                    outline: 'none',
                    fontFamily: 'inherit',
                    boxSizing: 'border-box',
                  }}
                  autoFocus
                />

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    marginTop: 14,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={includeScreenshot}
                    onChange={(e) => setIncludeScreenshot(e.target.checked)}
                    style={{ marginTop: 2, accentColor: '#B87333', width: 15, height: 15 }}
                  />
                  <span style={{ fontSize: 13, color: '#9CA3AF', lineHeight: 1.4 }}>
                    Include page URL in feedback{' '}
                    <span style={{ color: '#6B7280', fontSize: 12 }}>
                      (we&apos;ll note which page you&apos;re on: {pathname})
                    </span>
                  </span>
                </label>

                {error && (
                  <div style={{ marginTop: 12, padding: '10px 14px', background: '#7F1D1D', borderRadius: 8, fontSize: 13, color: '#FCA5A5' }}>
                    {error}
                  </div>
                )}

                <button
                  onClick={handleSubmit}
                  disabled={!message.trim() || submitting}
                  style={{
                    marginTop: 20,
                    width: '100%',
                    background: message.trim() && !submitting ? '#B87333' : '#1E2229',
                    color: message.trim() && !submitting ? '#0B0D10' : '#6B7280',
                    border: 'none',
                    borderRadius: 10,
                    padding: '12px 24px',
                    fontSize: 15,
                    fontWeight: 700,
                    cursor: message.trim() && !submitting ? 'pointer' : 'not-allowed',
                    transition: 'all 0.15s',
                  }}
                >
                  {submitting ? 'Sending…' : 'Send Feedback'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
