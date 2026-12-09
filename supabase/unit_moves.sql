-- Run once in the Supabase SQL Editor before using the Move button
create table if not exists public.unit_moves (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  inventory_id text not null,
  item_name text,
  imei text,
  from_branch text not null,
  to_branch text not null,
  note text
);

alter table public.unit_moves enable row level security;
grant select, insert, delete on public.unit_moves to anon;

-- Open to the public key because the app has no Supabase login
create policy "app access" on public.unit_moves
  for all to anon using (true) with check (true);
