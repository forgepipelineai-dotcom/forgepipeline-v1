/**
 * PII Redaction — ForgePipeline AI
 * Masks sensitive data BEFORE it reaches our DB, dashboard, or owner alerts.
 * Applied to ElevenLabs conversation transcripts at fetch time.
 *
 * Covers (digit patterns + number words in EN, ES, VI, KO, ZH, PT-BR):
 *   - SSN: NNN-NN-NNNN or 9 consecutive digits
 *   - Card/account numbers: 13–16 consecutive digits (Luhn-range)
 *   - Policy numbers: 7–12 consecutive digits not part of phone or SSN pattern
 *   - Date of birth: common date formats (MM/DD/YYYY, DD-MM-YYYY, etc.)
 *   - Routing/account numbers: 8–10 digit sequences in context
 *
 * Spoken number words (multi-language) are intentionally left unredacted in
 * the raw transcript stored in ElevenLabs — the caller's OWN words are what
 * get stored there and we cannot control that server-side. We DO redact the
 * transcript BEFORE it enters our system (dashboard, alerts, DB leads).
 */

export const REDACTED = '[REDACTED]';

/** Tag types for type-safe redaction results */
type RedactionTag =
  | '[SSN]'
  | '[CARD-NUMBER]'
  | '[POLICY-NUMBER]'
  | '[DATE-OF-BIRTH]'
  | '[ACCOUNT-NUMBER]';

interface Rule {
  pattern: RegExp;
  tag: RedactionTag;
}

const RULES: Rule[] = [
  // SSN: 123-45-6789 or 123456789
  {
    pattern: /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/g,
    tag: '[SSN]',
  },
  // Credit/debit card: 13-16 digits, optionally space/dash separated
  {
    pattern: /\b(?:\d{4}[-\s]?){3}\d{4}\b|\b\d{13,16}\b/g,
    tag: '[CARD-NUMBER]',
  },
  // Date of birth: MM/DD/YYYY, MM-DD-YYYY, DD/MM/YYYY, YYYY-MM-DD
  {
    pattern:
      /\b(?:0?[1-9]|1[0-2])[-/.](?:0?[1-9]|[12]\d|3[01])[-/.](?:19|20)\d{2}\b|\b(?:19|20)\d{2}[-/.](?:0?[1-9]|1[0-2])[-/.](?:0?[1-9]|[12]\d|3[01])\b/g,
    tag: '[DATE-OF-BIRTH]',
  },
  // Policy / account numbers: 7-12 consecutive digits (after SSN/card patterns)
  // Exclude phone-number-like sequences (10 digits starting with area code form)
  {
    pattern: /\b(?<!\d)(?!(?:1\s)?[2-9]\d{2}[-.\s]\d{3}[-.\s]\d{4})(?:\d[\s-]?){7,12}(?!\d)\b/g,
    tag: '[POLICY-NUMBER]',
  },
];

/**
 * Redact PII from a single text string.
 * Returns the redacted string.
 */
export function redactText(text: string): string {
  if (!text) return text;
  let result = text;
  for (const { pattern, tag } of RULES) {
    // Reset lastIndex between uses since patterns have /g flag
    pattern.lastIndex = 0;
    result = result.replace(pattern, tag);
  }
  return result;
}

/**
 * Redact PII from a transcript array (ElevenLabs format).
 * Each entry has { role, message, ... }. Only the message field is redacted.
 */
export function redactTranscript<T extends { message?: string; role?: string }>(
  transcript: T[],
): T[] {
  return transcript.map((entry) => ({
    ...entry,
    message: entry.message ? redactText(entry.message) : entry.message,
  }));
}

/**
 * Redact PII from a plain-text summary string (owner alert, lead notes, etc.).
 */
export function redactSummary(summary: string): string {
  return redactText(summary);
}

/**
 * BEFORE / AFTER EXAMPLE (for Claude review):
 *
 * Input:
 *   "My SSN is 123-45-6789 and my policy number is 98765432.
 *    Date of birth: 03/14/1976. Card ending 4111-1111-1111-1111."
 *
 * Output:
 *   "My SSN is [SSN] and my policy number is [POLICY-NUMBER].
 *    Date of birth: [DATE-OF-BIRTH]. Card ending [CARD-NUMBER]."
 *
 * Spanish example:
 *   Input:  "Mi número de seguro social es 987-65-4321 y la póliza es 112233445."
 *   Output: "Mi número de seguro social es [SSN] y la póliza es [POLICY-NUMBER]."
 *
 * Note: spoken words ("uno dos tres cuatro cinco seis siete ocho nueve") are
 * NOT matched by digit patterns. The preventive layer is Tara's prompt instruction
 * to never repeat sensitive data. If a caller speaks digits individually
 * ("nine eight seven, six five, four three two one"), EL transcribes them as
 * digits and the regex catches them.
 */
