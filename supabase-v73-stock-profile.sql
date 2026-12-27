-- GSMO/BUS BUSINESS V73 : seuils de stock et photos de profil
begin;
alter table public.products add column if not exists stock_minimum numeric not null default 0;
alter table public.profiles add column if not exists photo_url text;
grant select, update on table public.products to authenticated;
grant select on table public.profiles to authenticated;
grant update (photo_url) on table public.profiles to authenticated;
alter table public.profiles enable row level security;
drop policy if exists gsmo_profiles_update_own_photo_v73 on public.profiles;
create policy gsmo_profiles_update_own_photo_v73 on public.profiles
for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('gsmo-avatars','gsmo-avatars',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists gsmo_avatars_read_public_v73 on storage.objects;
create policy gsmo_avatars_read_public_v73 on storage.objects for select to public using (bucket_id='gsmo-avatars');
drop policy if exists gsmo_avatars_insert_own_v73 on storage.objects;
create policy gsmo_avatars_insert_own_v73 on storage.objects for insert to authenticated
with check (bucket_id='gsmo-avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists gsmo_avatars_update_own_v73 on storage.objects;
create policy gsmo_avatars_update_own_v73 on storage.objects for update to authenticated
using (bucket_id='gsmo-avatars' and (storage.foldername(name))[1]=auth.uid()::text)
with check (bucket_id='gsmo-avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists gsmo_avatars_delete_own_v73 on storage.objects;
create policy gsmo_avatars_delete_own_v73 on storage.objects for delete to authenticated
using (bucket_id='gsmo-avatars' and (storage.foldername(name))[1]=auth.uid()::text);

-- Alerte persistante lorsqu'un produit est épuisé ou atteint son seuil
create or replace function public.gsmo_notify_stock_threshold_v73()
returns trigger
language plpgsql
security definer
set search_path = public
as $gsmo_v73$
declare
  should_alert boolean := false;
  alert_title text;
  alert_body text;
begin
  if tg_op = 'INSERT' then
    should_alert := (coalesce(new.quantite,0) <= 0)
      or (coalesce(new.stock_minimum,0) > 0 and coalesce(new.quantite,0) <= new.stock_minimum);
  else
    should_alert := (
      coalesce(old.quantite,0) > 0 and coalesce(new.quantite,0) <= 0
    ) or (
      coalesce(new.stock_minimum,0) > 0
      and coalesce(old.quantite,0) > coalesce(old.stock_minimum,0)
      and coalesce(new.quantite,0) <= new.stock_minimum
    );
  end if;

  if should_alert then
    if coalesce(new.quantite,0) <= 0 then
      alert_title := 'Stock épuisé';
      alert_body := 'Le stock de ' || coalesce(new.nom,'un produit') || ' est épuisé.';
    else
      alert_title := 'Stock faible';
      alert_body := 'Le stock de ' || coalesce(new.nom,'un produit')
        || ' a atteint le seuil minimum (' || new.stock_minimum
        || '). Quantité restante : ' || new.quantite || '.';
    end if;

    insert into public.notifications (user_id, titre, contenu, lu)
    select p.id, alert_title, alert_body, false
    from public.profiles p
    where lower(trim(coalesce(p.role,''))) = 'patron';
  end if;

  return new;
end;
$gsmo_v73$;

drop trigger if exists gsmo_stock_threshold_notification_v73 on public.products;
create trigger gsmo_stock_threshold_notification_v73
after insert or update of quantite, stock_minimum
on public.products
for each row execute function public.gsmo_notify_stock_threshold_v73();

commit;
select table_name,column_name,data_type from information_schema.columns
where table_schema='public' and ((table_name='products' and column_name='stock_minimum') or (table_name='profiles' and column_name='photo_url'))
order by table_name,column_name;
select id,name,public from storage.buckets where id='gsmo-avatars';