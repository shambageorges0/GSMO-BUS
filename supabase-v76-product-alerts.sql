-- GSMO/BUS V76 : surveillance de l'ecoulement, invendus et pertes
begin;

create table if not exists public.gsmo_product_alert_settings (
  id boolean primary key default true check (id),
  days_without_sale integer not null default 30 check (days_without_sale between 1 and 3650),
  min_sell_through_pct numeric(7,2) not null default 10 check (min_sell_through_pct between 0 and 100),
  max_loss_pct numeric(7,2) not null default 5 check (max_loss_pct between 0 and 100),
  updated_at timestamptz not null default now()
);
insert into public.gsmo_product_alert_settings(id) values(true) on conflict(id) do nothing;
alter table public.gsmo_product_alert_settings enable row level security;
drop policy if exists gsmo_product_alert_settings_patron_v76 on public.gsmo_product_alert_settings;
create policy gsmo_product_alert_settings_patron_v76 on public.gsmo_product_alert_settings
for all to authenticated
using (exists(select 1 from public.profiles p where p.id=auth.uid() and lower(trim(p.role))='patron'))
with check (exists(select 1 from public.profiles p where p.id=auth.uid() and lower(trim(p.role))='patron'));
grant select,insert,update on public.gsmo_product_alert_settings to authenticated;

create or replace view public.gsmo_product_performance_v76
with (security_invoker=true) as
with sales_by_product as (
 select si.product_id,
        sum(case when s.created_at >= now()-interval '30 days' then coalesce(si.quantity,0) else 0 end) as sold_30d,
        sum(case when s.created_at >= now()-interval '60 days' then coalesce(si.quantity,0) else 0 end) as sold_60d,
        sum(case when s.created_at >= now()-interval '90 days' then coalesce(si.quantity,0) else 0 end) as sold_90d,
        sum(coalesce(si.quantity,0)) as sold_total,
        max(s.created_at) as last_sold_at
 from public.sale_items si join public.sales s on s.id=si.sale_id
 group by si.product_id
),
losses_by_product as (
 select sm.product_id,
        sum(coalesce(sm.quantity,0)) as loss_qty,
        max(sm.created_at) as last_loss_at,
        string_agg(distinct coalesce(sm.reason,sm.movement_type,''),', ') as loss_reasons
 from public.stock_movements sm
 where lower(coalesce(sm.movement_type,'')) like '%perte%'
    or lower(coalesce(sm.movement_type,'')) like '%casse%'
    or lower(coalesce(sm.reason,'')) like '%perte%'
    or lower(coalesce(sm.reason,'')) like '%cass%'
 group by sm.product_id
)
select p.id as product_id,p.nom as product_name,coalesce(p.quantite,0) as current_qty,
       coalesce(sb.sold_30d,0) as sold_30d,coalesce(sb.sold_60d,0) as sold_60d,
       coalesce(sb.sold_90d,0) as sold_90d,coalesce(sb.sold_total,0) as sold_total,
       sb.last_sold_at,coalesce(lb.loss_qty,0) as loss_qty,lb.last_loss_at,lb.loss_reasons,
       case when coalesce(sb.sold_total,0)+coalesce(p.quantite,0)+coalesce(lb.loss_qty,0)>0
            then round(100.0*coalesce(sb.sold_total,0)/(coalesce(sb.sold_total,0)+coalesce(p.quantite,0)+coalesce(lb.loss_qty,0)),2)
            else 0 end as sell_through_pct,
       case when coalesce(sb.sold_total,0)+coalesce(p.quantite,0)+coalesce(lb.loss_qty,0)>0
            then round(100.0*coalesce(lb.loss_qty,0)/(coalesce(sb.sold_total,0)+coalesce(p.quantite,0)+coalesce(lb.loss_qty,0)),2)
            else 0 end as loss_pct,
       coalesce(sb.last_sold_at,p.created_at) as activity_reference
from public.products p
left join sales_by_product sb on sb.product_id=p.id
left join losses_by_product lb on lb.product_id=p.id;

grant select on public.gsmo_product_performance_v76 to authenticated;
commit;

-- Vérification
select product_name,current_qty,sold_30d,sold_60d,sold_90d,last_sold_at,
       sell_through_pct,loss_qty,loss_pct
from public.gsmo_product_performance_v76
order by loss_pct desc,sell_through_pct asc;
