// M1 — Approved-Prices Rules Engine Types
// Security Gate: Dec 17
// These types govern all M1 price quotation logic for Tara + PCS bot.

export interface ApprovedPrice {
  id: string;
  org_id: string;
  key: string;
  label: string;
  value: string;
  requires_human: boolean;
  active: boolean;
  approved_by: string;
  approved_at: string;
}

export interface M1ValidateRequest {
  key: string;
  quoted_value: string;
  org_id: string;
}

export interface M1ValidateResponse {
  allowed: boolean;
  reason?: string;
}

export type M1AdminAction = 'upsert' | 'retire';

export interface M1AdminRequest {
  action: M1AdminAction;
  key: string;
  label?: string;
  value?: string;
  requires_human?: boolean;
}

export interface M1PriceStructuredJson {
  key: string;
  label: string;
  value: string;
  [key: string]: unknown; // required for Prisma InputJsonObject compatibility
}
