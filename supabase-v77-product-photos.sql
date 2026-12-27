-- GSMO/BUS BUSINESS V77 — ajout non destructif des photos de produits
-- Cette migration ajoute uniquement photo_url et un bucket dédié.
begin;

alter table public.products
  add column if not exists photo_url text;

grant select on public.products to authenticated;
grant update (photo_url) on public.products to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gsmo-product-photos',
  'gsmo-product-photos',
  true,
  5242880,
  array['image/jpeg','image/png','image/webp','image/heic','image/heif']
)
on conflict (id) do update
set public = true,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','image/heic','image/heif'];

drop policy if exists gsmo_product_photos_public_read_v77 on storage.objects;
create policy gsmo_product_photos_public_read_v77
on storage.objects for select to public
using (bucket_id = 'gsmo-product-photos');

drop policy if exists gsmo_product_photos_patron_insert_v77 on storage.objects;
create policy gsmo_product_photos_patron_insert_v77
on storage.objects for insert to authenticated
with check (
  bucket_id = 'gsmo-product-photos'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(trim(coalesce(p.role, ''))) = 'patron'
  )
);

drop policy if exists gsmo_product_photos_patron_update_v77 on storage.objects;
create policy gsmo_product_photos_patron_update_v77
on storage.objects for update to authenticated
using (
  bucket_id = 'gsmo-product-photos'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(trim(coalesce(p.role, ''))) = 'patron'
  )
)
with check (
  bucket_id = 'gsmo-product-photos'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(trim(coalesce(p.role, ''))) = 'patron'
  )
);

drop policy if exists gsmo_product_photos_patron_delete_v77 on storage.objects;
create policy gsmo_product_photos_patron_delete_v77
on storage.objects for delete to authenticated
using (
  bucket_id = 'gsmo-product-photos'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and lower(trim(coalesce(p.role, ''))) = 'patron'
  )
);

commit;

-- Vérification : la colonne et le bucket doivent apparaître.
select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'products'
  and column_name = 'photo_url';

select id, name, public, file_size_limit
from storage.buckets
where id = 'gsmo-product-photos';
