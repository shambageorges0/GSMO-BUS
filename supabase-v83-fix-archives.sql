-- GSMO/BUS V83 — fix archive read grants while keeping RLS enabled.
grant select on table public.vendor_reports,public.sales,public.stock_movements to authenticated;
create table if not exists public.gsmo_archives(
 id uuid primary key default gen_random_uuid(),
 entity_type text not null check(entity_type in ('vendor_report','sale','stock_movement')),
 record_id uuid not null,archived_data jsonb not null,
 archived_by uuid not null references auth.users(id),created_at timestamptz not null default now(),
 unique(entity_type,record_id)
);
alter table public.gsmo_archives enable row level security;
grant select on table public.gsmo_archives to authenticated;
drop policy if exists gsmo_archives_patron_read on public.gsmo_archives;
create policy gsmo_archives_patron_read on public.gsmo_archives for select to authenticated
using(exists(select 1 from public.profiles p where p.id=auth.uid() and lower(p.role)='patron'));
create or replace function public.gsmo_archive_record_v82(p_entity_type text,p_record_id uuid)
returns uuid language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare v_role text;v_data jsonb;v_id uuid;
begin
 if auth.uid() is null then raise exception 'Connexion requise.';end if;
 select lower(role) into v_role from public.profiles where id=auth.uid();
 if v_role<>'patron' then raise exception 'Action réservée au Patron.';end if;
 if p_entity_type='vendor_report' then select to_jsonb(t) into v_data from public.vendor_reports t where id=p_record_id;
 elsif p_entity_type='sale' then select to_jsonb(t) into v_data from public.sales t where id=p_record_id;
 elsif p_entity_type='stock_movement' then select to_jsonb(t) into v_data from public.stock_movements t where id=p_record_id;
 else raise exception 'Type d’archive non autorisé.';end if;
 if v_data is null then raise exception 'Enregistrement introuvable.';end if;
 insert into public.gsmo_archives(entity_type,record_id,archived_data,archived_by) values(p_entity_type,p_record_id,v_data,auth.uid())
 on conflict(entity_type,record_id) do update set archived_data=excluded.archived_data,archived_by=auth.uid(),created_at=now() returning id into v_id;
 return v_id;
end $$;
revoke all on function public.gsmo_archive_record_v82(text,uuid) from public;
grant execute on function public.gsmo_archive_record_v82(text,uuid) to authenticated;