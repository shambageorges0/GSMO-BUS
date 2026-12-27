-- GSMO/BUS V72 — notifications persistantes des appels entrants, manqués et refusés
-- À exécuter dans Supabase > SQL Editor après V71.
begin;

alter table public.gsmo_call_signals
  drop constraint if exists gsmo_call_signals_kind_check;
alter table public.gsmo_call_signals
  add constraint gsmo_call_signals_kind_check
  check (kind in ('offer','answer','ice','hangup','missed','rejected'));

grant usage on schema public to authenticated;
grant select, insert on table public.gsmo_call_signals to authenticated;

create or replace function public.gsmo_v72_call_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  sender_name text;
  title_text text;
  body_text text;
begin
  if new.kind not in ('offer','missed','rejected') then
    return new;
  end if;

  select coalesce(nullif(nom,''),'Un utilisateur GSMO/BUS')
    into sender_name
  from public.profiles
  where id = new.from_user;

  if sender_name is null then
    sender_name := 'Un utilisateur GSMO/BUS';
  end if;

  if new.kind = 'offer' then
    title_text := 'Appel entrant';
    body_text := sender_name || ' vous appelle.';
  elsif new.kind = 'missed' then
    title_text := 'Appel manqué';
    body_text := 'Vous avez manqué un appel de ' || sender_name || '.';
  else
    title_text := 'Appel refusé';
    body_text := sender_name || ' a refusé votre appel.';
  end if;

  insert into public.notifications
    (user_id,titre,contenu,lu,created_at,type,lien,actor_id)
  values
    (new.to_user,title_text,body_text,false,now(),'call','calls',new.from_user);

  return new;
exception when others then
  raise warning 'GSMO V72 notification appel: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists gsmo_v72_call_notify on public.gsmo_call_signals;
create trigger gsmo_v72_call_notify
after insert on public.gsmo_call_signals
for each row execute function public.gsmo_v72_call_notification();

commit;
