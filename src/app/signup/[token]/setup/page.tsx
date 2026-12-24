// ForgePipeline AI — Sign-up Step 3: Setup Form
// Agency info, business hours, carrier, insurance lines, A2P compliance.
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

const C = {
  bg: '#0B0D10',
  surface: '#13161C',
  border: '#1E2229',
  copper: '#B87333',
  text: '#F9FAFB',
  muted: '#6B7280',
  green: '#10B981',
  error: '#EF4444',
};

function inputStyle(): React.CSSProperties {
  return {
    width: '100%',
    background: '#0B0D10',
    border: `1px solid ${C.border}`,
    borderRadius: 8,
    color: C.text,
    padding: '10px 14px',
    fontSize: 15,
    outline: 'none',
    boxSizing: 'border-box',
  };
}

function labelStyle(): React.CSSProperties {
  return { display: 'block', color: C.muted, fontSize: 13, marginBottom: 6, fontWeight: 500 };
}

function selectStyle(): React.CSSProperties {
  return {
    ...inputStyle(),
    appearance: 'none' as const,
    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath fill='%236B7280' d='M1.41 0L6 4.58 10.59 0 12 1.41l-6 6-6-6z'/%3E%3C/svg%3E")`,
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'right 14px center',
    paddingRight: 36,
    cursor: 'pointer',
  };
}

const CARRIERS = ['AT&T', 'Verizon', 'T-Mobile', 'Other', 'VoIP/Office'];
const INSURANCE_LINES = ['Auto', 'Home', 'Life', 'Commercial', 'Health', 'Other'];
const BUSINESS_TYPES = [
  { value: 'sole_proprietor', label: 'Sole Proprietor' },
  { value: 'llc', label: 'LLC' },
  { value: 'corporation', label: 'Corporation' },
  { value: 'partnership', label: 'Partnership' },
];

export default function SetupPage({ params }: { params: { token: string } }) {
  const router = useRouter();
  const { token } = params;

  // Core fields
  const [agencyName, setAgencyName] = useState('');
  const [businessPhone, setBusinessPhone] = useState('');
  const [businessHours, setBusinessHours] = useState('Mon-Fri 9am-5pm');
  const [carrier, setCarrier] = useState('');
  const [linesOfInsurance, setLinesOfInsurance] = useState<string[]>([]);
  const [afterHoursMsg, setAfterHoursMsg] = useState('');
  const [ownerCell, setOwnerCell] = useState('');

  // A2P fields
  const [a2pOpen, setA2pOpen] = useState(false);
  const [legalName, setLegalName] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [ein, setEin] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [zip, setZip] = useState('');
  const [website, setWebsite] = useState('');
  const [contactEmail, setContactEmail] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function toggleLine(line: string) {
    setLinesOfInsurance((prev) =>
      prev.includes(line) ? prev.filter((l) => l !== line) : [...prev, line]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!agencyName.trim()) { setError('Agency name is required.'); return; }
    if (!businessPhone.trim()) { setError('Business phone is required.'); return; }
    if (!carrier) { setError('Please select your phone carrier.'); return; }
    if (linesOfInsurance.length === 0) { setError('Select at least one line of insurance.'); return; }
    if (!afterHoursMsg.trim()) { setError('After-hours message is required.'); return; }

    setLoading(true);
    try {
      const res = await fetch('/api/signup/complete-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          agencyName,
          businessPhone,
          businessHours,
          carrier,
          linesOfInsurance,
          afterHoursMsg,
          ownerCell,
          // A2P
          legalName,
          businessType,
          ein,
          address,
          city,
          state,
          zip,
          website,
          contactEmail,
        }),
      });
      const data = await res.json() as { error?: string; ok?: boolean };
      if (!res.ok) {
        setError(data.error ?? 'Something went wrong.');
        return;
      }
      router.push(`/signup/${token}/forwarding`);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <h1 style={{ color: C.text, fontSize: 22, fontWeight: 700, marginBottom: 4, marginTop: 0 }}>
        Tell us about your agency
      </h1>
      <p style={{ color: C.muted, fontSize: 14, marginBottom: 28, marginTop: 0 }}>
        Step 3 of 3 &mdash; This sets up Tara for your specific business.
      </p>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Agency Name */}
        <div>
          <label style={labelStyle()}>Agency / business name *</label>
          <input
            type="text"
            value={agencyName}
            onChange={(e) => setAgencyName(e.target.value)}
            required
            placeholder="Smith Insurance Agency"
            style={inputStyle()}
          />
        </div>

        {/* Business Phone */}
        <div>
          <label style={labelStyle()}>Business phone (your existing number) *</label>
          <input
            type="tel"
            value={businessPhone}
            onChange={(e) => setBusinessPhone(e.target.value)}
            required
            placeholder="(404) 555-0100"
            style={inputStyle()}
          />
        </div>

        {/* Business Hours */}
        <div>
          <label style={labelStyle()}>Business hours *</label>
          <input
            type="text"
            value={businessHours}
            onChange={(e) => setBusinessHours(e.target.value)}
            required
            placeholder="Mon-Fri 9am-5pm"
            style={inputStyle()}
          />
        </div>

        {/* Carrier */}
        <div>
          <label style={labelStyle()}>Phone carrier *</label>
          <select
            value={carrier}
            onChange={(e) => setCarrier(e.target.value)}
            required
            style={selectStyle()}
          >
            <option value="">Select your carrier...</option>
            {CARRIERS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {/* Lines of Insurance */}
        <div>
          <label style={labelStyle()}>Lines of insurance *</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {INSURANCE_LINES.map((line) => {
              const selected = linesOfInsurance.includes(line);
              return (
                <button
                  key={line}
                  type="button"
                  onClick={() => toggleLine(line)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: 20,
                    border: `1px solid ${selected ? C.copper : C.border}`,
                    background: selected ? 'rgba(184,115,51,0.15)' : 'transparent',
                    color: selected ? C.copper : C.muted,
                    fontSize: 13,
                    fontWeight: selected ? 600 : 400,
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                >
                  {line}
                </button>
              );
            })}
          </div>
        </div>

        {/* After-hours message */}
        <div>
          <label style={labelStyle()}>After-hours message *</label>
          <p style={{ color: C.muted, fontSize: 12, marginBottom: 6, marginTop: 0 }}>
            What should Tara say when called outside business hours? (2-3 sentences)
          </p>
          <textarea
            value={afterHoursMsg}
            onChange={(e) => setAfterHoursMsg(e.target.value)}
            required
            rows={3}
            placeholder="Hi, thanks for calling Smith Insurance. We're currently closed but Tara, our AI assistant, can collect your information and have an agent call you back first thing tomorrow morning."
            style={{ ...inputStyle(), resize: 'vertical', lineHeight: 1.5 }}
          />
        </div>

        {/* Owner cell for lead alerts */}
        <div>
          <label style={labelStyle()}>Owner cell for lead alerts (optional)</label>
          <p style={{ color: C.muted, fontSize: 12, marginBottom: 6, marginTop: 0 }}>
            Receive a text alert whenever Tara captures a new lead.
          </p>
          <input
            type="tel"
            value={ownerCell}
            onChange={(e) => setOwnerCell(e.target.value)}
            placeholder="+1 (404) 555-0199"
            style={inputStyle()}
          />
        </div>

        {/* A2P Compliance Section (collapsible) */}
        <div style={{ border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden' }}>
          <button
            type="button"
            onClick={() => setA2pOpen((o) => !o)}
            style={{
              width: '100%',
              background: 'transparent',
              border: 'none',
              padding: '14px 16px',
              color: C.text,
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span>For text message compliance</span>
            <svg
              width={16}
              height={16}
              fill="none"
              stroke={C.muted}
              strokeWidth={2}
              viewBox="0 0 24 24"
              style={{ transform: a2pOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {a2pOpen && (
            <div style={{ padding: '0 16px 20px', display: 'flex', flexDirection: 'column', gap: 16, borderTop: `1px solid ${C.border}` }}>
              <p style={{ color: C.muted, fontSize: 12, marginTop: 14, marginBottom: 0 }}>
                Required for SMS delivery compliance (A2P 10DLC). We submit this to carriers on your behalf.
              </p>

              <div>
                <label style={labelStyle()}>Legal business name (if different from agency name)</label>
                <input type="text" value={legalName} onChange={(e) => setLegalName(e.target.value)} placeholder="Smith Insurance Agency LLC" style={inputStyle()} />
              </div>

              <div>
                <label style={labelStyle()}>Business type</label>
                <select value={businessType} onChange={(e) => setBusinessType(e.target.value)} style={selectStyle()}>
                  <option value="">Select...</option>
                  {BUSINESS_TYPES.map((bt) => (
                    <option key={bt.value} value={bt.value}>{bt.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle()}>EIN (optional for sole proprietors)</label>
                <p style={{ color: C.muted, fontSize: 12, marginBottom: 6, marginTop: 0 }}>Leave blank if sole proprietor.</p>
                <input type="text" value={ein} onChange={(e) => setEin(e.target.value)} placeholder="12-3456789" style={inputStyle()} />
              </div>

              <div>
                <label style={labelStyle()}>Business address</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="123 Main St" style={inputStyle()} />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 100px', gap: 8 }}>
                    <input type="text" value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" style={inputStyle()} />
                    <input type="text" value={state} onChange={(e) => setState(e.target.value)} placeholder="GA" maxLength={2} style={inputStyle()} />
                    <input type="text" value={zip} onChange={(e) => setZip(e.target.value)} placeholder="30301" maxLength={10} style={inputStyle()} />
                  </div>
                </div>
              </div>

              <div>
                <label style={labelStyle()}>Business website</label>
                <input type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://smithinsurance.com" style={inputStyle()} />
              </div>

              <div>
                <label style={labelStyle()}>Contact email for compliance</label>
                <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="compliance@smithinsurance.com" style={inputStyle()} />
              </div>
            </div>
          )}
        </div>

        {error && (
          <div style={{ background: '#1F1A1A', border: `1px solid ${C.error}`, borderRadius: 8, padding: '10px 14px', color: C.error, fontSize: 14 }}>
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          style={{
            background: C.copper,
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            padding: '12px 20px',
            fontSize: 15,
            fontWeight: 600,
            cursor: loading ? 'not-allowed' : 'pointer',
            opacity: loading ? 0.7 : 1,
          }}
        >
          {loading ? 'Saving...' : 'Complete setup'}
        </button>
      </form>
    </>
  );
}
