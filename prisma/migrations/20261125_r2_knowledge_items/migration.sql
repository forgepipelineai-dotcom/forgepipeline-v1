-- Migration: R2 Business-Rules Engine — knowledge_items table + ownerPhone
-- Author: Rune · Date: 2026-11-25 · Ref: FORGE-OS Architecture Update 002 §17-R2

-- ─────────────────────────────────────────────
-- New enums
-- ─────────────────────────────────────────────
CREATE TYPE "KnowledgeItemType" AS ENUM (
  'RULE',
  'PRICE',
  'SERVICE',
  'POLICY',
  'PROCEDURE',
  'FACT',
  'RECURRING_TASK'
);

CREATE TYPE "KnowledgeItemScope" AS ENUM (
  'PERMANENT',
  'TEMPORARY',
  'ONE_TIME'
);

CREATE TYPE "KnowledgeItemStatus" AS ENUM (
  'DRAFT',
  'APPROVED',
  'RETIRED'
);

-- ─────────────────────────────────────────────
-- Add ownerPhone to organizations
-- ─────────────────────────────────────────────
ALTER TABLE "organizations"
  ADD COLUMN IF NOT EXISTS "ownerPhone" TEXT;

-- ─────────────────────────────────────────────
-- Create knowledge_items table
-- ─────────────────────────────────────────────
CREATE TABLE "knowledge_items" (
  "id"              TEXT NOT NULL,
  "organizationId"  TEXT NOT NULL,
  "type"            "KnowledgeItemType" NOT NULL,
  "scope"           "KnowledgeItemScope" NOT NULL DEFAULT 'PERMANENT',
  "body"            TEXT NOT NULL,
  "structuredJson"  JSONB,
  "status"          "KnowledgeItemStatus" NOT NULL DEFAULT 'DRAFT',
  "version"         INTEGER NOT NULL DEFAULT 1,
  "supersedesId"    TEXT,
  "sourceMessageId" TEXT,
  "validFrom"       TIMESTAMP(3),
  "validTo"         TIMESTAMP(3),
  "approvedBy"      TEXT,
  "approvedAt"      TIMESTAMP(3),
  "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "knowledge_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "knowledge_items_organizationId_fkey"
    FOREIGN KEY ("organizationId")
    REFERENCES "organizations"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "knowledge_items_supersedesId_fkey"
    FOREIGN KEY ("supersedesId")
    REFERENCES "knowledge_items"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

-- ─────────────────────────────────────────────
-- Indexes
-- ─────────────────────────────────────────────
CREATE INDEX "knowledge_items_organizationId_status_type_idx"
  ON "knowledge_items"("organizationId", "status", "type");

-- ─────────────────────────────────────────────
-- Auto-update updatedAt trigger
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_knowledge_items_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW."updatedAt" = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER knowledge_items_updated_at
  BEFORE UPDATE ON "knowledge_items"
  FOR EACH ROW EXECUTE FUNCTION update_knowledge_items_updated_at();

-- ─────────────────────────────────────────────
-- RLS (row-level security) — §4 M2 prereq
-- Enable but allow service role full access;
-- anon/authenticated scoped to their own org.
-- (Full RLS policy goes in R1 migration; this
--  enables the table so it's ready.)
-- ─────────────────────────────────────────────
ALTER TABLE "knowledge_items" ENABLE ROW LEVEL SECURITY;

-- Service role bypass (Prisma uses service role)
CREATE POLICY "service_role_all" ON "knowledge_items"
  FOR ALL TO service_role USING (true) WITH CHECK (true);
