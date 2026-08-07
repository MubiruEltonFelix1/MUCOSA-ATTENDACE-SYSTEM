-- ============================================================
-- 006: President's signature on receipts
-- Adds optional signatory fields to settings, rendered in the
-- "Authorised signature" block of every receipt.
-- Run this in the Supabase SQL Editor. Safe to run repeatedly.
-- ============================================================

alter table public.settings
  add column if not exists signature_url text,
  add column if not exists signatory_name text,
  add column if not exists signatory_title text not null default 'President';
