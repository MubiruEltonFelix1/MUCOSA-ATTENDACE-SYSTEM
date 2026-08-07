-- ============================================================
-- 007: Currency setting
-- Adds a currency code (default UGX) shown on receipts, the
-- receipt email and the membership-fee note.
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

alter table public.settings
  add column if not exists currency text not null default 'UGX';
