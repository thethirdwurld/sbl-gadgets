-- Run once in the Supabase SQL Editor before using Notes on sales
alter table public.sales add column if not exists notes text;
