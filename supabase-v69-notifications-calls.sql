-- GSMO/BUS V69 — notifications et signalisation des appels
-- Exécuter ce bloc une seule fois dans Supabase > SQL Editor.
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
 only_patron boolean:=false;
begin
 begin
  actor:=nullif(coalesce(j->>'vendeur_id',j->>'user_id',j->>'created_by',j->>'client_id',j->>'user_id'), '')::uuid;
 exception when others then actor:=null;
 end;
 if tg_table_name='sales' then
  titre:='Nouvelle vente'; contenu:='Une vente vient d’être enregistrée.'; lien:='sales';
 elsif tg_table_name='attendance' then
  titre:='Pointage mis à jour'; contenu:='Une présence vient d’être enregistrée ou modifiée.'; lien:='attendance';
 elsif tg_table_name='orders' then
  titre:='Commande mise à jour'; contenu:='Une commande client vient d’être enregistrée ou modifiée.'; lien:='orders';
 elsif tg_table_name='stock_movements' or tg_table_name='mouvements_stock' then
  titre:='Mouvement de stock'; contenu:='Une entrée, sortie ou correction de stock vient d’être enregistrée.'; lien:='stock';
 elsif tg_table_name='expenses' or tg_table_name='cash_movements' or tg_table_name='mouvements_caisse' or tg_table_name='salary_payments' or tg_table_name='paiements_salaires' then
  only_patron:=true;
  titre:=case when tg_table_name in ('salary_payments','paiements_salaires') then 'Paiement de salaire' else 'Mouvement financier' end;
  contenu:='Une opération financière vient d’être enregistrée.'; lien:='';
 else return new;
 end if;
 for rec in
  select p.id,p.role from public.profiles p
  where lower(coalesce(p.role,''))='patron'
     or (not only_patron and actor is not null and p.id=actor)
 loop
  if rec.id is not null then
   insert into public.notifications(user_id,titre,contenu,lu,created_at,type,lien,actor_id)
   values(rec.id,titre,contenu,false,now(),tg_table_name,nullif(lien,''),actor);
  end if;
 end loop;
 return new;
exception when others then
 raise warning 'GSMO V69 notification trigger: %',sqlerrm;
 return new;
end $$;
do $$
declare t text;
begin
 foreach t in array array['sales','attendance','orders','stock_movements','mouvements_stock','expenses','cash_movements','mouvements_caisse','salary_payments','paiements_salaires'] loop
  if to_regclass('public.'||t) is not null then
   execute format('drop trigger if exists gsmo_v69_notify on public.%I',t);
   execute format('create trigger gsmo_v69_notify after insert or update on public.%I for each row execute function public.gsmo_v69_notify_event()',t);
  end if;
 end loop;
end $$;
do $$
begin
 alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null;
when undefined_object then raise notice 'Publication supabase_realtime non disponible; activez Realtime manuellement.';
end $$;
do $$
begin
 alter publication supabase_realtime add table public.gsmo_call_signals;
exception when duplicate_object then null;
when undefined_object then raise notice 'Publication supabase_realtime non disponible; activez Realtime manuellement.';
end $$;
commit;
