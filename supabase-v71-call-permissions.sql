-- GSMO/BUS V71 — correction des permissions Supabase pour les appels
-- À exécuter une seule fois (réexécutable sans danger) dans Supabase > SQL Editor.
begin;

create table if not exists public.gsmo_call_signals (
  id uuid primary key default gen_random_uuid(),
  call_id uuid,
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('offer','answer','ice','hangup')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists gsmo_call_signals_to
  on public.gsmo_call_signals(to_user, created_at desc);

alter table public.gsmo_call_signals enable row level security;

-- Supabase exige les GRANT SQL en plus des politiques RLS.
grant usage on schema public to authenticated;
grant select, insert on table public.gsmo_call_signals to authenticated;

drop policy if exists gsmo_v70_signal_select on public.gsmo_call_signals;
drop policy if exists gsmo_v70_signal_insert on public.gsmo_call_signals;
drop policy if exists gsmo_v71_signal_select on public.gsmo_call_signals;
drop policy if exists gsmo_v71_signal_insert on public.gsmo_call_signals;

create policy gsmo_v71_signal_select
on public.gsmo_call_signals
for select
to authenticated
using (auth.uid() = from_user or auth.uid() = to_user);

create policy gsmo_v71_signal_insert
on public.gsmo_call_signals
for insert
to authenticated
with check (
  auth.uid() = from_user
  and from_user <> to_user
  and kind in ('offer','answer','ice','hangup')
);

-- Active le flux temps réel pour la réception des appels.
do $$
begin
  alter publication supabase_realtime add table public.gsmo_call_signals;
exception
  when duplicate_object then null;
  when undefined_object then
    raise notice 'Publication supabase_realtime indisponible : activez Realtime dans Supabase.';
end $$;

commit;
