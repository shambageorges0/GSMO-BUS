-- GSMO/BUS V70 : alertes ventes, présences, commandes, stock, finance et messages
begin;
alter table public.notifications add column if not exists type text, add column if not exists lien text, add column if not exists actor_id uuid;
create or replace function public.gsmo_v70_operation_notification()
returns trigger language plpgsql security definer set search_path=public as $$
declare j jsonb:=to_jsonb(new); actor uuid; t text; msg text; dest text; patron_only boolean:=false; rec record;
begin
 begin actor:=nullif(coalesce(j->>'vendeur_id',j->>'user_id',j->>'created_by',j->>'sender_id'), '')::uuid; exception when others then actor:=null; end;
 case tg_table_name
 when 'sales' then t:='Nouvelle vente';msg:='Une vente vient d’être enregistrée.';dest:='sales';
 when 'attendance' then t:='Pointage mis à jour';msg:='Une présence vient d’être enregistrée.';dest:='attendance';
 when 'orders' then t:='Nouvelle commande';msg:='Une commande vient d’être enregistrée.';dest:='orders';
 when 'stock_movements' then t:='Mouvement de stock';msg:='Une entrée, sortie ou perte de stock a été enregistrée.';dest:='stock';
 when 'expenses' then t:='Dépense enregistrée';msg:='Une dépense a été enregistrée.';dest:=null;patron_only:=true;
 when 'cash_movements' then t:='Mouvement de caisse';msg:='Un mouvement de caisse a été enregistré.';dest:=null;patron_only:=true;
 when 'mouvements_caisse' then t:='Mouvement de caisse';msg:='Un mouvement de caisse a été enregistré.';dest:=null;patron_only:=true;
 when 'salary_payments' then t:='Paiement de salaire';msg:='Un paiement de salaire a été enregistré.';dest:=null;patron_only:=true;
 when 'paiements_salaires' then t:='Paiement de salaire';msg:='Un paiement de salaire a été enregistré.';dest:=null;patron_only:=true;
 else return new;
 end case;
 for rec in select id,role from public.profiles where lower(coalesce(role,''))='patron' or (not patron_only and actor is not null and id=actor) loop
  insert into public.notifications(user_id,titre,contenu,lu,created_at,type,lien,actor_id) values(rec.id,t,msg,false,now(),tg_table_name,dest,actor);
 end loop;
 return new;
exception when others then raise warning 'GSMO V70 event notification %: %',tg_table_name,sqlerrm;return new;
end $$;
do $$ declare t text; begin
 foreach t in array array['sales','attendance','orders','stock_movements','expenses','cash_movements','mouvements_caisse','salary_payments','paiements_salaires'] loop
  if to_regclass('public.'||t) is not null then
   execute format('drop trigger if exists gsmo_v70_notify on public.%I',t);
   execute format('create trigger gsmo_v70_notify after insert on public.%I for each row execute function public.gsmo_v70_operation_notification()',t);
  end if;
 end loop;
end $$;
create or replace function public.gsmo_v70_message_notification()
returns trigger language plpgsql security definer set search_path=public as $$
declare sender_name text;
begin
 select coalesce(nom,'Utilisateur') into sender_name from public.profiles where id=new.sender_id;
 insert into public.notifications(user_id,titre,contenu,lu,created_at,type,lien,actor_id)
 values(new.recipient_id,'Nouveau message de '||coalesce(sender_name,'Utilisateur'),coalesce(nullif(new.message_text,''),'Vous avez reçu une pièce jointe.'),false,now(),'message','messaging',new.sender_id);
 return new;
exception when others then raise warning 'GSMO V70 message notification: %',sqlerrm;return new;
end $$;
drop trigger if exists gsmo_v70_message_notify on public.gsmo_messages;
create trigger gsmo_v70_message_notify after insert on public.gsmo_messages for each row execute function public.gsmo_v70_message_notification();
create table if not exists public.gsmo_call_signals (
 id uuid primary key default gen_random_uuid(),
 call_id uuid,
 from_user uuid not null references auth.users(id) on delete cascade,
 to_user uuid not null references auth.users(id) on delete cascade,
 kind text not null check (kind in ('offer','answer','ice','hangup')),
 payload jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists gsmo_v70_call_signals_to on public.gsmo_call_signals(to_user,created_at desc);
alter table public.gsmo_call_signals enable row level security;
drop policy if exists gsmo_v70_signal_select on public.gsmo_call_signals;
create policy gsmo_v70_signal_select on public.gsmo_call_signals for select to authenticated using(auth.uid()=from_user or auth.uid()=to_user);
drop policy if exists gsmo_v70_signal_insert on public.gsmo_call_signals;
create policy gsmo_v70_signal_insert on public.gsmo_call_signals for insert to authenticated with check(auth.uid()=from_user and from_user<>to_user);
alter table public.notifications enable row level security;
drop policy if exists gsmo_v70_notification_select on public.notifications;
create policy gsmo_v70_notification_select on public.notifications for select to authenticated using(auth.uid()=user_id);
drop policy if exists gsmo_v70_notification_update on public.notifications;
create policy gsmo_v70_notification_update on public.notifications for update to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
do $$ begin alter publication supabase_realtime add table public.notifications; exception when duplicate_object then null; when undefined_object then raise notice 'Activez Realtime pour notifications'; end $$;
do $$ begin alter publication supabase_realtime add table public.gsmo_call_signals; exception when duplicate_object then null; when undefined_object then raise notice 'Activez Realtime pour appels'; end $$;
commit;
