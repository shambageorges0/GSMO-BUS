-- GSMO/BUS V69 — tables et droits pour appels + notifications
-- À exécuter une seule fois dans Supabase > SQL Editor.
begin;
alter table public.notifications
  add column if not exists type text,
  add column if not exists lien text,
  add column if not exists actor_id uuid;
create table if not exists public.gsmo_call_signals (
 id uuid primary key default gen_random_uuid(),
 call_id uuid,
 from_user uuid not null references auth.users(id) on delete cascade,
 to_user uuid not null references auth.users(id) on delete cascade,
 kind text not null check (kind in ('offer','answer','ice','hangup')),
 payload jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists gsmo_call_signals_to_created on public.gsmo_call_signals(to_user,created_at desc);
alter table public.gsmo_call_signals enable row level security;
drop policy if exists gsmo_call_signal_read_participant on public.gsmo_call_signals;
create policy gsmo_call_signal_read_participant on public.gsmo_call_signals for select to authenticated
 using (auth.uid()=from_user or auth.uid()=to_user);
drop policy if exists gsmo_call_signal_insert_sender on public.gsmo_call_signals;
create policy gsmo_call_signal_insert_sender on public.gsmo_call_signals for insert to authenticated
 with check (auth.uid()=from_user and from_user<>to_user);
drop policy if exists gsmo_call_signal_update_participant on public.gsmo_call_signals;
create policy gsmo_call_signal_update_participant on public.gsmo_call_signals for update to authenticated
 using (auth.uid()=from_user or auth.uid()=to_user)
 with check (auth.uid()=from_user or auth.uid()=to_user);
alter table public.notifications enable row level security;
drop policy if exists gsmo_v69_notifications_read_own on public.notifications;
create policy gsmo_v69_notifications_read_own on public.notifications for select to authenticated using (auth.uid()=user_id);
drop policy if exists gsmo_v69_notifications_update_own on public.notifications;
create policy gsmo_v69_notifications_update_own on public.notifications for update to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
create or replace function public.gsmo_v69_notify_event()
returns trigger language plpgsql security definer set search_path=public as $$
declare
 j jsonb:=to_jsonb(new);
 actor uuid;
 rec record;
 titre text;
 contenu text;
 lien text;
begin
 actor:=nullif(coalesce(j->>'vendeur_id',j->>'user_id',j->>'created_by',j->>'client_id'), '')::uuid;
 if tg_table_name='sales' then
   titre:='Nouvelle vente'; contenu:='Une vente vient d’être enregistrée.'; lien:='sales';
 elsif tg_table_name='attendance' then
   titre:='Pointage mis à jour'; contenu:='Une présence vient d’être enregistrée ou modifiée.'; lien:='attendance';
 elsif tg_table_name='orders' then
   titre:='Commande mise à jour'; contenu:='Une commande client vient d’être enregistrée ou modifiée.'; lien:='orders';
 else return new;
 end if;
 for rec in
   select p.id,p.role from public.profiles p
   where lower(coalesce(p.role,''))='patron'
      or (actor is not null and p.id=actor)
      or (tg_table_name='orders' and actor is not null and p.id=actor)
 loop
   if rec.id is not null then
     insert into public.notifications(user_id,titre,contenu,lu,created_at,type,lien,actor_id)
     values(rec.id,titre,contenu,false,now(),tg_table_name,lien,actor);
   end if;
 end loop;
 return new;
exception when others then
 raise warning 'GSMO V69 notification trigger: %',sqlerrm;
 return new;
end $$;
drop trigger if exists gsmo_v69_sales_notify on public.sales;
create trigger gsmo_v69_sales_notify after insert on public.sales for each row execute function public.gsmo_v69_notify_event();
drop trigger if exists gsmo_v69_attendance_notify on public.attendance;
create trigger gsmo_v69_attendance_notify after insert or update on public.attendance for each row execute function public.gsmo_v69_notify_event();
drop trigger if exists gsmo_v69_orders_notify on public.orders;
create trigger gsmo_v69_orders_notify after insert or update on public.orders for each row execute function public.gsmo_v69_notify_event();
commit;
