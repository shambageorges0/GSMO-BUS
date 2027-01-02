-- V84.1 — Hold suspected vendor duplicate sales for Patron review.
create table if not exists public.gsmo_sale_review_v84(
 id uuid primary key default gen_random_uuid(),request_id uuid not null unique,
 seller_id uuid not null references public.profiles(id),product_id uuid not null references public.products(id),
 quantity numeric not null check(quantity>0),unit_price numeric not null check(unit_price>0),client_name text,
 requested_by uuid not null references public.profiles(id),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 reviewed_by uuid references public.profiles(id),reviewed_at timestamptz,sale_id uuid references public.sales(id),
 created_at timestamptz not null default now()
);
alter table public.gsmo_sale_review_v84 enable row level security;
grant select on public.gsmo_sale_review_v84 to authenticated;
drop policy if exists gsmo_sale_review_patron_read_v84 on public.gsmo_sale_review_v84;
create policy gsmo_sale_review_patron_read_v84 on public.gsmo_sale_review_v84 for select to authenticated
using(exists(select 1 from public.profiles p where p.id=auth.uid() and lower(p.role)='patron'));
drop policy if exists gsmo_sale_review_seller_read_v84 on public.gsmo_sale_review_v84;
create policy gsmo_sale_review_seller_read_v84 on public.gsmo_sale_review_v84 for select to authenticated using(seller_id=auth.uid());

create or replace function public.gsmo_record_sale_v84(p_request_id uuid,p_seller_id uuid,p_product_id uuid,p_quantity numeric,p_unit_price numeric,p_client_name text default null,p_confirm_similar boolean default false)
returns jsonb language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare v_actor uuid:=auth.uid();v_actor_role text;v_seller_role text;v_product public.products%rowtype;v_sale_id uuid;v_total numeric;v_duplicate record;v_existing uuid;v_review uuid;v_new_review boolean:=false;
begin
 if v_actor is null then raise exception 'Connexion requise.';end if;
 if p_request_id is null or p_seller_id is null or p_product_id is null or p_quantity is null or p_quantity<=0 or p_unit_price is null or p_unit_price<=0 then raise exception 'Données de vente invalides.';end if;
 select lower(role) into v_actor_role from public.profiles where id=v_actor;select lower(role) into v_seller_role from public.profiles where id=p_seller_id;
 if v_actor_role='patron' then if coalesce(v_seller_role,'') not in ('patron','vendeur','associe') then raise exception 'Choisissez un compte Patron, Vendeur ou Associé.';end if;
 elsif v_actor_role in ('vendeur','associe') then if p_seller_id<>v_actor then raise exception 'Un vendeur ou associé ne peut enregistrer une vente qu’en son propre nom.';end if;
 else raise exception 'Action réservée au Patron, au Vendeur ou à l’Associé.';end if;
 select id into v_existing from public.sales where request_id=p_request_id;if v_existing is not null then return jsonb_build_object('succes',true,'sale_id',v_existing,'duplicate_request',true);end if;
 select s.id,s.created_at into v_duplicate from public.sales s join public.sale_items si on si.sale_id=s.id where s.vendeur_id=p_seller_id and s.created_by is not null and s.created_by<>v_actor and si.product_id=p_product_id and si.quantity=p_quantity and si.unit_price=p_unit_price and s.created_at>now()-interval '10 minutes' order by s.created_at desc limit 1;
 if found and not p_confirm_similar then
  if v_actor_role in ('vendeur','associe') then
   insert into public.gsmo_sale_review_v84(request_id,seller_id,product_id,quantity,unit_price,client_name,requested_by)
   values(p_request_id,p_seller_id,p_product_id,p_quantity,p_unit_price,nullif(trim(coalesce(p_client_name,'')),''),v_actor)
   on conflict(request_id) do nothing returning id into v_review;
   if v_review is null then select id into v_review from public.gsmo_sale_review_v84 where request_id=p_request_id;else v_new_review:=true;end if;
   if v_new_review then insert into public.notifications(user_id,titre,contenu,lu,created_at,type,lien,actor_id)
    select id,'Vente à confirmer','Une vente de votre vendeur ressemble à une vente déjà enregistrée. Vérifiez le doublon avant validation.',false,now(),'sale_review','salesReview',v_actor from public.profiles where lower(role)='patron';end if;
   return jsonb_build_object('succes',false,'review_required',true,'review_id',v_review,'message','Cette vente ressemble à une vente déjà enregistrée par le Patron. Une demande de confirmation a été envoyée au Patron. La vente ne sera comptabilisée qu’après sa décision.');
  end if;
  return jsonb_build_object('succes',false,'duplicate',true,'existing_sale_id',v_duplicate.id,'message','Une vente très similaire existe déjà pour ce compte. Confirmez qu’il s’agit bien d’une nouvelle vente.');
 end if;
 select * into v_product from public.products where id=p_product_id for update;if not found then raise exception 'Produit introuvable.';end if;
 if v_product.quantite<p_quantity then raise exception 'Stock insuffisant. Stock disponible : %.',v_product.quantite;end if;
 v_total:=p_quantity*p_unit_price;
 insert into public.sales(vendeur_id,montant_total,devise,created_by,request_id) values(p_seller_id,v_total,'CDF',v_actor,p_request_id) returning id into v_sale_id;
 insert into public.sale_items(sale_id,product_id,quantity,unit_price,total) values(v_sale_id,p_product_id,p_quantity,p_unit_price,v_total);
 update public.products set quantite=quantite-p_quantity where id=p_product_id;
 insert into public.stock_movements(product_id,user_id,movement_type,quantity,reason) values(p_product_id,p_seller_id,'vente',p_quantity,'Vente GSMO attribuée par '||v_actor_role);
 insert into public.gsmo_sale_payments(sale_id,client_name,amount,devise,payment_method,received_by,payment_date,notes)
 values(v_sale_id,nullif(trim(coalesce(p_client_name,'')),''),v_total,'CDF','Espèces',v_actor,now(),case when v_actor_role='patron' and p_seller_id<>v_actor then 'Vente enregistrée par le Patron au nom du vendeur/associé.' else 'Vente enregistrée depuis le compte utilisateur.' end);
 return jsonb_build_object('succes',true,'sale_id',v_sale_id,'total',v_total,'remaining_stock',v_product.quantite-p_quantity,'seller_id',p_seller_id,'created_by',v_actor);
end $$;
revoke all on function public.gsmo_record_sale_v84(uuid,uuid,uuid,numeric,numeric,text,boolean) from public;
grant execute on function public.gsmo_record_sale_v84(uuid,uuid,uuid,numeric,numeric,text,boolean) to authenticated;

create or replace function public.gsmo_review_sale_v84(p_review_id uuid,p_decision text)
returns jsonb language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare v_role text;v_review public.gsmo_sale_review_v84%rowtype;v_result jsonb;
begin
 if auth.uid() is null then raise exception 'Connexion requise.';end if;select lower(role) into v_role from public.profiles where id=auth.uid();if v_role<>'patron' then raise exception 'Décision réservée au Patron.';end if;
 select * into v_review from public.gsmo_sale_review_v84 where id=p_review_id for update;if not found then raise exception 'Demande de vente introuvable.';end if;
 if v_review.status<>'pending' then raise exception 'Cette demande a déjà été traitée.';end if;
 if lower(p_decision)='reject' then
  update public.gsmo_sale_review_v84 set status='rejected',reviewed_by=auth.uid(),reviewed_at=now() where id=p_review_id;
  insert into public.notifications(user_id,titre,contenu,lu,created_at,type,lien,actor_id) values(v_review.seller_id,'Vente refusée','Le Patron a refusé cette vente après vérification d’un possible doublon.',false,now(),'sale_review','mySales',auth.uid());
  return jsonb_build_object('succes',true,'decision','rejected','message','Vente refusée : aucun mouvement de stock ou de caisse créé.');
 elsif lower(p_decision)='approve' then
  v_result:=public.gsmo_record_sale_v84(v_review.request_id,v_review.seller_id,v_review.product_id,v_review.quantity,v_review.unit_price,v_review.client_name,true);
  if coalesce((v_result->>'succes')::boolean,false)=false then raise exception 'Vente non validée : %',coalesce(v_result->>'message','erreur');end if;
  update public.gsmo_sale_review_v84 set status='approved',reviewed_by=auth.uid(),reviewed_at=now(),sale_id=(v_result->>'sale_id')::uuid where id=p_review_id;
  insert into public.notifications(user_id,titre,contenu,lu,created_at,type,lien,actor_id) values(v_review.seller_id,'Vente validée par le Patron','Le Patron a confirmé votre nouvelle vente. Elle est maintenant comptabilisée.',false,now(),'sale_review','mySales',auth.uid());
  return jsonb_build_object('succes',true,'decision','approved','sale_id',v_result->>'sale_id','message','Vente confirmée et enregistrée.');
 else raise exception 'Décision invalide.';end if;
end $$;
revoke all on function public.gsmo_review_sale_v84(uuid,text) from public;
grant execute on function public.gsmo_review_sale_v84(uuid,text) to authenticated;