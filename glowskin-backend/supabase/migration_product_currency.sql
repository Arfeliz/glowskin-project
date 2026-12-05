-- Run in the Supabase SQL Editor to store a currency for each product.
alter table public.products
  add column if not exists currency text not null default 'USD';
