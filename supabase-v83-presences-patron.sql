-- GSMO/BUS V83 : saisie Patron des présences/absences, sans suppression de l'historique.
alter table public.attendance add column if not exists motif text;

create unique index if not exists attendance_vendeur_date_unique_v83
  on public.attendance (vendeur_id, date_presence)
  where vendeur_id is not null;

create or replace function public.gsmo_patron_set_attendance_v83(
  p_vendeur_id uuid,
  p_date_presence date,
  p_statut text,
  p_heure_arrivee timestamptz default null,
  p_heure_depart timestamptz default null,
  p_motif text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_role text;
  v_id uuid;
  v_status text;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  select lower(role) into v_role from public.profiles where id = auth.uid();
  if v_role <> 'patron' then raise exception 'Action réservée au Patron.'; end if;
  if not exists(select 1 from public.profiles where id=p_vendeur_id and lower(role)='vendeur') then
    raise exception 'Compte vendeur introuvable ou rôle incorrect.';
  end if;
  v_status := lower(trim(coalesce(p_statut,'')));
  if v_status not in ('present','absent') then raise exception 'Statut invalide.'; end if;
  if v_status='present' and p_heure_arrivee is null then
    raise exception 'L’heure d’arrivée est obligatoire pour une présence.';
  end if;
  if p_heure_depart is not null and p_heure_arrivee is null then
    raise exception 'Une heure de départ exige une heure d’arrivée.';
  end if;
  insert into public.attendance(
    vendeur_id,date_presence,heure_arrivee,heure_depart,statut,
    validation_statut,valide_par,valide_le,motif
  ) values (
    p_vendeur_id,p_date_presence,
    case when v_status='present' then p_heure_arrivee else null end,
    case when v_status='present' then p_heure_depart else null end,
    v_status,'validee',auth.uid(),now(),nullif(trim(coalesce(p_motif,'')),'')
  )
  on conflict (vendeur_id,date_presence) where vendeur_id is not null
  do update set
    heure_arrivee=excluded.heure_arrivee,
    heure_depart=excluded.heure_depart,
    statut=excluded.statut,
    validation_statut='validee',
    valide_par=auth.uid(),
    valide_le=now(),
    motif=excluded.motif
  returning id into v_id;
  return jsonb_build_object('succes',true,'id',v_id,'message',
    case when v_status='absent' then 'Absence enregistrée et validée.' else 'Présence enregistrée et validée.' end);
end;
$$;

revoke all on function public.gsmo_patron_set_attendance_v83(uuid,date,text,timestamptz,timestamptz,text) from public;
grant execute on function public.gsmo_patron_set_attendance_v83(uuid,date,text,timestamptz,timestamptz,text) to authenticated;
