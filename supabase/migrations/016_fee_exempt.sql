-- ============================================================
-- 016: Fee-exempt members (executives, patrons, honorary…)
-- Members can be marked fee-exempt with a reason. Exempt members
-- are not charged; they only ever appear in the Collections
-- summary if a payment is actually recorded via a receipt.
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

alter table public.members
  add column if not exists fee_exempt boolean not null default false,
  add column if not exists fee_exempt_reason text;
