-- GSMO/BUS V84: attributed sales and duplicate checks; Patron attendance is authoritative.
alter table public.sales add column if not exists created_by uuid references public.profiles(id);
alter table public.sales add column if not exists request_id uuid;
create unique index if not exists sales_request_id_v84_unique on public.sales(request_id) where request_id is not null;
drop policy if exists "Associé consulte ses ventes attribuées v84" on public.sales;
create policy "Associé consulte ses ventes attribuées v84" on public.sales for select to authenticated using(vendeur_id=auth.uid() and public.current_user_role()='associe');
create or replace function public.gsmo_record_sale_v84(p_request_id uuid,p_seller_id uuid,p_product_id uuid,p_quantity numeric,p_unit_price numeric,p_client_name text default null,p_confirm_similar boolean default false)
returns jsonb language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare v_actor uuid:=auth.uid();v_actor_role text;v_seller_role text;v_product public.products%rowtype;v_sale_id uuid;v_total numeric;v_duplicate record;v_existing uuid;
begin
 if v_actor is null then raise exception 'Connexion requise.';end if;
 if p_request_id is null or p_seller_id is null or p_product_id is null or p_quantity is null or p_quantity<=0 or p_unit_price is null or p_unit_price<=0 then raise exception 'Données de vente invalides.';end if;
 select lower(role) into v_actor_role from public.profiles where id=v_actor;select lower(role) into v_seller_role from public.profiles where id=p_seller_id;
 if v_actor_role='patron' then if coalesce(v_seller_role,'') not in ('patron','vendeur','associe') then raise exception 'Choisissez un compte Patron, Vendeur ou Associé actif.';end if;
 elsif v_actor_role in ('vendeur','associe') then if p_seller_id<>v_actor then raise exception 'Un vendeur ou associé ne peut enregistrer une vente qu’en son propre nom.';end if;
 else raise exception 'Action réservée au Patron, au Vendeur ou à l’Associé.';end if;
 select id into v_existing from public.sales where request_id=p_request_id;if v_existing is not null then return jsonb_build_object('succes',true,'sale_id',v_existing,'duplicate_request',true);end if;
 select s.id,s.created_at into v_duplicate from public.sales s join public.sale_items si on si.sale_id=s.id where s.vendeur_id=p_seller_id and s.created_by is not null and s.created_by<>v_actor and si.product_id=p_product_id and si.quantity=p_quantity and si.unit_price=p_unit_price and s.created_at>now()-interval '10 minutes' order by s.created_at desc limit 1;
 if found and not p_confirm_similar then return jsonb_build_object('succes',false,'duplicate',true,'existing_sale_id',v_duplicate.id,'message','Une vente très similaire a déjà été enregistrée au nom de ce compte dans les 10 dernières minutes. Vérifiez qu’il ne s’agit pas d’un doublon avant de confirmer une nouvelle vente.');end if;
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
drop policy if exists gsmo_presence_access on public.attendance;
drop policy if exists "Vendeur peut enregistrer presence" on public.attendance;
drop policy if exists "Vendeur peut modifier sa presence" on public.attendance;
drop policy if exists "Vendeur peut enregistrer presence v84" on public.attendance;
drop policy if exists "Vendeur peut modifier presence non validee v84" on public.attendance;
create policy "Vendeur peut enregistrer presence v84" on public.attendance for insert to authenticated with check(vendeur_id=auth.uid() and coalesce(validation_statut,'en_attente')='en_attente' and valide_par is null);
create policy "Vendeur peut modifier presence non validee v84" on public.attendance for update to authenticated using(vendeur_id=auth.uid() and coalesce(validation_statut,'en_attente')='en_attente' and valide_par is null) with check(vendeur_id=auth.uid() and coalesce(validation_statut,'en_attente')='en_attente' and valide_par is null);
create or replace function public.gsmo_patron_set_attendance_v83(p_vendeur_id uuid,p_date_presence date,p_statut text,p_heure_arrivee timestamptz default null,p_heure_depart timestamptz default null,p_motif text default null)
returns jsonb language plpgsql security definer set search_path=public,auth,pg_temp as $$
declare v_role text;v_id uuid;v_status text;v_motif text;
begin
 if auth.uid() is null then raise exception 'Connexion requise.';end if;select lower(role) into v_role from public.profiles where id=auth.uid();if v_role<>'patron' then raise exception 'Action réservée au Patron.';end if;
 if not exists(select 1 from public.profiles where id=p_vendeur_id and lower(role)='vendeur') then raise exception 'Compte vendeur introuvable ou rôle incorrect.';end if;
 v_status:=lower(trim(coalesce(p_statut,'')));if v_status not in ('present','absent','retard') then raise exception 'Statut invalide.';end if;
 if v_status in ('present','retard') and p_heure_arrivee is null then raise exception 'L’heure d’arrivée est obligatoire.';end if;
 if p_heure_depart is not null and p_heure_arrivee is null then raise exception 'Une heure de départ exige une heure d’arrivée.';end if;
 v_motif:=nullif(trim(coalesce(p_motif,'')),'');if v_status='retard' then v_motif:=concat_ws(' — ','RETARD',v_motif);end if;
 insert into public.attendance(vendeur_id,date_presence,heure_arrivee,heure_depart,statut,validation_statut,valide_par,valide_le,motif)
 values(p_vendeur_id,p_date_presence,case when v_status='absent' then null else p_heure_arrivee end,case when v_status='absent' then null else p_heure_depart end,case when v_status='retard' then 'present' else v_status end,'validee',auth.uid(),now(),v_motif)
 on conflict(vendeur_id,date_presence) where vendeur_id is not null do update set heure_arrivee=excluded.heure_arrivee,heure_depart=excluded.heure_depart,statut=excluded.statut,validation_statut='validee',valide_par=auth.uid(),valide_le=now(),motif=excluded.motif returning id into v_id;
 return jsonb_build_object('succes',true,'id',v_id,'message',case when v_status='absent' then 'Absence enregistrée et validée.' when v_status='retard' then 'Retard enregistré et validé.' else 'Présence enregistrée et validée.' end);
end $$;
revoke all on function public.gsmo_patron_set_attendance_v83(uuid,date,text,timestamptz,timestamptz,text) from public;
grant execute on function public.gsmo_patron_set_attendance_v83(uuid,date,text,timestamptz,timestamptz,text) to authenticated;
create or replace function public.gsmo_pointer_arrivee() returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_date date:=current_date;v_presence public.attendance%rowtype;
begin
 if v_user is null then raise exception 'Utilisateur non connecté';end if;if lower(public.current_user_role())<>'vendeur' then raise exception 'Accès réservé au vendeur';end if;perform pg_advisory_xact_lock(hashtextextended(v_user::text,0));
 select * into v_presence from public.attendance where vendeur_id=v_user and date_presence=v_date for update;
 if found then if v_presence.valide_par is not null then raise exception 'Le Patron a déjà enregistré et validé votre pointage. Contactez-le pour toute correction.';end if;
 if v_presence.heure_arrivee is not null then return jsonb_build_object('succes',false,'message','Arrivée déjà enregistrée');end if;
 update public.attendance set heure_arrivee=now(),statut='present' where id=v_presence.id returning * into v_presence;
 else insert into public.attendance(vendeur_id,date_presence,heure_arrivee,statut) values(v_user,v_date,now(),'present') returning * into v_presence;end if;
 return jsonb_build_object('succes',true,'operation','arrivee','date',v_presence.date_presence,'heure_arrivee',v_presence.heure_arrivee,'message','Début de service enregistré');
end $$;
create or replace function public.gsmo_pointer_depart() returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid();v_date date:=current_date;v_presence public.attendance%rowtype;v_heures numeric;
begin
 if v_user is null then raise exception 'Utilisateur non connecté';end if;if lower(public.current_user_role())<>'vendeur' then raise exception 'Accès réservé au vendeur';end if;perform pg_advisory_xact_lock(hashtextextended(v_user::text,0));
 select * into v_presence from public.attendance where vendeur_id=v_user and date_presence=v_date for update;
 if not found then return jsonb_build_object('succes',false,'message','Aucune arrivée enregistrée aujourd’hui');end if;
 if v_presence.valide_par is not null then raise exception 'Le Patron a déjà enregistré et validé votre pointage. Contactez-le pour toute correction.';end if;
 if v_presence.heure_arrivee is null then return jsonb_build_object('succes',false,'message','Heure d’arrivée manquante');end if;
 if v_presence.heure_depart is not null then return jsonb_build_object('succes',false,'message','Départ déjà enregistré');end if;
 update public.attendance set heure_depart=now() where id=v_presence.id returning * into v_presence;
 v_heures:=greatest(0,extract(epoch from(v_presence.heure_depart-v_presence.heure_arrivee))/3600.0);
 return jsonb_build_object('succes',true,'operation','depart','date',v_presence.date_presence,'heure_arrivee',v_presence.heure_arrivee,'heure_depart',v_presence.heure_depart,'heures_prestes',round(v_heures,2),'message','Fin de service enregistrée');
end $$;