-- =============================================================================
-- FoodTrace — 0700 dashboard aggregations + two workflow transactions
-- All functions are SECURITY INVOKER: results are limited by the caller's RLS.
-- =============================================================================

-- Weekly finished units and batch count per product category
create or replace function public.dashboard_production_trend(p_from date, p_to date default current_date)
returns table (period date, category public.product_category, units bigint, batches bigint)
language sql stable set search_path = '' as $$
  select date_trunc('week', pb.started_at)::date, p.category,
         coalesce(sum(fl.quantity_units), 0)::bigint, count(distinct pb.id)::bigint
    from public.production_batch pb
    join public.product p on p.id = pb.product_id
    left join public.finished_lot fl on fl.batch_id = pb.id
   where pb.started_at::date between p_from and p_to
   group by 1, 2
   order by 1, 2
$$;

-- Weekly quality outcomes (completed tests only)
create or replace function public.dashboard_quality_trend(p_from date, p_to date default current_date)
returns table (period date, tests bigint, failures bigint, ingredient_failures bigint, finished_failures bigint)
language sql stable set search_path = '' as $$
  select date_trunc('week', q.tested_at)::date,
         count(*)::bigint,
         count(*) filter (where q.result = 'fail')::bigint,
         count(*) filter (where q.result = 'fail' and q.ingredient_lot_id is not null)::bigint,
         count(*) filter (where q.result = 'fail' and q.finished_lot_id is not null)::bigint
    from public.quality_test q
   where q.result <> 'pending' and q.tested_at::date between p_from and p_to
   group by 1
   order by 1
$$;

-- Weekly dispatches and on-time performance
create or replace function public.dashboard_shipment_trend(p_from date, p_to date default current_date)
returns table (period date, dispatched bigint, delivered_on_time bigint, delivered_late bigint, units bigint)
language sql stable set search_path = '' as $$
  select date_trunc('week', s.dispatched_at)::date,
         count(*)::bigint,
         count(*) filter (where s.delivered_at is not null and s.delivered_at <= s.expected_arrival_at)::bigint,
         count(*) filter (where s.delivered_at is not null and s.delivered_at > s.expected_arrival_at)::bigint,
         coalesce(sum((select sum(si.quantity_units) from public.shipment_item si where si.shipment_id = s.id)), 0)::bigint
    from public.shipment s
   where s.dispatched_at is not null and s.dispatched_at::date between p_from and p_to
   group by 1
   order by 1
$$;

-- Stock position per product
create or replace function public.inventory_by_product()
returns table (product_id uuid, sku text, name text, available bigint, quarantined bigint, on_hold bigint,
               expiring_14d bigint, min_stock_units integer)
language sql stable set search_path = '' as $$
  select p.id, p.sku, p.name,
         coalesce(sum(i.quantity_on_hand) filter (where i.status = 'available' and fl.status = 'released'
                                                  and fl.expiry_date >= current_date), 0)::bigint,
         coalesce(sum(i.quantity_on_hand) filter (where i.status = 'quarantined'), 0)::bigint,
         coalesce(sum(i.quantity_on_hand) filter (where i.status = 'hold'), 0)::bigint,
         coalesce(sum(i.quantity_on_hand) filter (where fl.expiry_date between current_date and current_date + 14), 0)::bigint,
         p.min_stock_units
    from public.product p
    left join public.production_batch pb on pb.product_id = p.id
    left join public.finished_lot fl on fl.batch_id = pb.id
    left join public.inventory i on i.finished_lot_id = fl.id
   group by p.id
   order by p.name
$$;

-- Unified recent activity feed built from the business tables themselves
create or replace function public.recent_activity(p_limit integer default 20)
returns table (at timestamptz, kind text, title text, detail text, ref_type text, ref_id uuid)
language sql stable set search_path = '' as $$
  select * from (
    select pb.started_at, 'production', 'Batch ' || pb.batch_code || ' started', p.name || ' · ' || f.name,
           'production_batch', pb.id
      from public.production_batch pb join public.product p on p.id = pb.product_id join public.factory f on f.id = pb.factory_id
    union all
    select q.tested_at, case when q.result = 'fail' then 'quality_fail' else 'quality' end,
           q.test_code || ' ' || case q.result when 'fail' then 'failed' when 'pass' then 'passed' else 'pending' end,
           q.parameter || coalesce(' · ' || q.measured_value || ' ' || q.unit, ''), 'quality_test', q.id
      from public.quality_test q
    union all
    select s.dispatched_at, 'shipment', s.shipment_code || ' dispatched', r.name, 'shipment', s.id
      from public.shipment s join public.retailer r on r.id = s.retailer_id where s.dispatched_at is not null
    union all
    select s.delivered_at, 'delivery', s.shipment_code || ' delivered', r.name, 'shipment', s.id
      from public.shipment s join public.retailer r on r.id = s.retailer_id where s.delivered_at is not null
    union all
    select r.opened_at, 'recall', r.recall_code || ' opened', r.title, 'recall', r.id from public.recall r
    union all
    select il.received_date::timestamptz + interval '9 hours', 'receipt', il.lot_code || ' received',
           i.name || ' · ' || s.name, 'ingredient_lot', il.id
      from public.ingredient_lot il join public.ingredient i on i.id = il.ingredient_id
      join public.supplier s on s.id = il.supplier_id where il.received_date is not null
  ) a(at, kind, title, detail, ref_type, ref_id)
  where a.at <= now()
  order by a.at desc
  limit least(greatest(p_limit, 1), 100)
$$;

-- TX: goods-in for an ordered ingredient lot (receipt quantity + accept/reject decision)
create or replace function public.receive_ingredient_lot(
  p_lot_id uuid, p_received_date date, p_quantity numeric, p_accept boolean)
returns void
language plpgsql set search_path = '' as $$
declare v_lot public.ingredient_lot%rowtype;
begin
  select * into v_lot from public.ingredient_lot where id = p_lot_id for update;
  if not found then raise exception 'ingredient lot not found or not visible to you' using errcode = 'no_data_found'; end if;
  if v_lot.status <> 'pending' then
    raise exception 'lot % has already been processed (status %)', v_lot.lot_code, v_lot.status using errcode = 'check_violation';
  end if;
  if p_received_date > current_date then
    raise exception 'receipt date cannot be in the future' using errcode = 'check_violation';
  end if;
  if p_quantity < 0 or p_quantity > v_lot.quantity_ordered * 1.2 then
    raise exception 'received quantity must be between 0 and 120%% of the ordered %', v_lot.quantity_ordered
      using errcode = 'check_violation';
  end if;
  update public.ingredient_lot
     set received_date = p_received_date,
         quantity_received = p_quantity,
         status = case when p_accept then 'accepted' else 'rejected' end::public.ingredient_lot_status
   where id = p_lot_id;
end $$;

-- TX: release a held finished lot — only after a passing re-test newer than its latest failure
create or replace function public.release_finished_lot(p_finished_lot_id uuid) returns void
language plpgsql set search_path = '' as $$
declare v_status public.finished_lot_status; v_last_fail timestamptz; v_last_pass timestamptz;
begin
  select status into v_status from public.finished_lot where id = p_finished_lot_id for update;
  if not found then raise exception 'finished lot not found' using errcode = 'no_data_found'; end if;
  if v_status <> 'on_hold' then
    raise exception 'only lots on hold can be released (lot is %)', v_status using errcode = 'check_violation';
  end if;
  select max(tested_at) filter (where result = 'fail'), max(tested_at) filter (where result = 'pass')
    into v_last_fail, v_last_pass from public.quality_test where finished_lot_id = p_finished_lot_id;
  if v_last_pass is null or (v_last_fail is not null and v_last_pass <= v_last_fail) then
    raise exception 'record a passing re-test before releasing this lot' using errcode = 'check_violation';
  end if;
  update public.finished_lot set status = 'released' where id = p_finished_lot_id;
  update public.inventory set status = 'available' where finished_lot_id = p_finished_lot_id and status = 'hold';
end $$;

revoke execute on function public.dashboard_production_trend(date, date), public.dashboard_quality_trend(date, date),
  public.dashboard_shipment_trend(date, date), public.inventory_by_product(), public.recent_activity(integer),
  public.receive_ingredient_lot(uuid, date, numeric, boolean), public.release_finished_lot(uuid) from public, anon;
grant execute on function public.dashboard_production_trend(date, date), public.dashboard_quality_trend(date, date),
  public.dashboard_shipment_trend(date, date), public.inventory_by_product(), public.recent_activity(integer),
  public.receive_ingredient_lot(uuid, date, numeric, boolean), public.release_finished_lot(uuid) to authenticated;
