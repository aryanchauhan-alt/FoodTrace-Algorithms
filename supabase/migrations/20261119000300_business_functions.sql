-- =============================================================================
-- FoodTrace — 0300 business functions
-- Every write function is a single transaction (a PL/pgSQL function body runs
-- atomically): any raised exception rolls back every change it made.
-- Functions are SECURITY INVOKER, so the caller's RLS policies still apply.
-- =============================================================================

create sequence if not exists public.doc_number_seq;

-- Next human-readable code, e.g. next_code('PB') -> 'PB-2026-0241'
create or replace function public.next_code(p_prefix text) returns text
language plpgsql volatile set search_path = '' as $$
begin
  return format('%s-%s-%s', p_prefix, to_char(now(), 'YYYY'), lpad(nextval('public.doc_number_seq')::text, 4, '0'));
end $$;

-- ---------------------------------------------------------------------------
-- Quantities
-- ---------------------------------------------------------------------------
create or replace function public.ingredient_lot_remaining(p_lot_id uuid) returns numeric
language sql stable set search_path = '' as $$
  select il.quantity_received - coalesce((select sum(bi.quantity_used) from public.batch_input bi
                                          where bi.ingredient_lot_id = il.id), 0)
  from public.ingredient_lot il where il.id = p_lot_id
$$;

-- Dispatchable units of a lot in a warehouse (0 if quarantined / held / recalled / expired)
create or replace function public.lot_available_units(p_finished_lot_id uuid, p_warehouse_id uuid) returns integer
language sql stable set search_path = '' as $$
  select coalesce((
    select i.quantity_on_hand from public.inventory i
    join public.finished_lot fl on fl.id = i.finished_lot_id
    where i.finished_lot_id = p_finished_lot_id and i.warehouse_id = p_warehouse_id
      and i.status = 'available' and fl.status = 'released' and fl.expiry_date >= current_date), 0)
$$;

-- ---------------------------------------------------------------------------
-- FEFO allocation plan: earliest-expiring saleable lots first
-- ---------------------------------------------------------------------------
create or replace function public.allocate_fefo(p_product_id uuid, p_warehouse_id uuid, p_units integer)
returns table (finished_lot_id uuid, lot_code text, expiry_date date, available_units integer, allocated_units integer)
language plpgsql stable set search_path = '' as $$
declare v_total integer;
begin
  if p_units is null or p_units <= 0 then
    raise exception 'units must be positive' using errcode = 'check_violation';
  end if;
  select coalesce(sum(i.quantity_on_hand), 0) into v_total
    from public.inventory i
    join public.finished_lot fl on fl.id = i.finished_lot_id
    join public.production_batch pb on pb.id = fl.batch_id
   where pb.product_id = p_product_id and i.warehouse_id = p_warehouse_id
     and i.status = 'available' and fl.status = 'released' and fl.expiry_date >= current_date
     and i.quantity_on_hand > 0;
  if v_total < p_units then
    raise exception 'only % saleable units available, % requested', v_total, p_units using errcode = 'check_violation';
  end if;

  return query
  with stock as (
    select fl.id, fl.lot_code, fl.expiry_date, i.quantity_on_hand as qty,
           sum(i.quantity_on_hand) over (order by fl.expiry_date, fl.lot_code) - i.quantity_on_hand as before_qty
      from public.inventory i
      join public.finished_lot fl on fl.id = i.finished_lot_id
      join public.production_batch pb on pb.id = fl.batch_id
     where pb.product_id = p_product_id and i.warehouse_id = p_warehouse_id
       and i.status = 'available' and fl.status = 'released' and fl.expiry_date >= current_date
       and i.quantity_on_hand > 0)
  select s.id, s.lot_code, s.expiry_date, s.qty, least(s.qty, p_units - s.before_qty)::integer
    from stock s
   where s.before_qty < p_units
   order by s.expiry_date, s.lot_code;
end $$;

-- ---------------------------------------------------------------------------
-- TX: create production batch + consume ingredients
-- p_inputs = [{"ingredient_lot_id": uuid, "quantity": numeric}, ...]
-- ---------------------------------------------------------------------------
create or replace function public.create_production_batch(
  p_product_id uuid, p_factory_id uuid, p_planned_units integer, p_supervisor text,
  p_inputs jsonb, p_line_no smallint default 1, p_batch_code text default null)
returns uuid
language plpgsql set search_path = '' as $$
declare
  v_batch_id uuid;
  v_input    record;
begin
  if p_inputs is null or jsonb_typeof(p_inputs) <> 'array' or jsonb_array_length(p_inputs) = 0 then
    raise exception 'a production batch needs at least one ingredient input' using errcode = 'check_violation';
  end if;

  insert into public.production_batch (batch_code, product_id, factory_id, line_no, planned_units,
                                       supervisor_name, status, created_by)
  values (coalesce(p_batch_code, public.next_code('PB')), p_product_id, p_factory_id, p_line_no,
          p_planned_units, p_supervisor, 'in_progress', auth.uid())
  returning id into v_batch_id;

  -- deterministic lock order (by lot id) prevents deadlocks between concurrent batches
  for v_input in
    select (e ->> 'ingredient_lot_id')::uuid as lot_id, sum((e ->> 'quantity')::numeric) as qty
      from jsonb_array_elements(p_inputs) e
     group by 1 order by 1
  loop
    insert into public.batch_input (batch_id, ingredient_lot_id, quantity_used)
    values (v_batch_id, v_input.lot_id, v_input.qty);    -- trg_guard_batch_input validates & locks
  end loop;
  return v_batch_id;
end $$;

-- ---------------------------------------------------------------------------
-- TX: register a finished lot and receive it into a warehouse
-- ---------------------------------------------------------------------------
create or replace function public.register_finished_lot(
  p_batch_id uuid, p_units integer, p_warehouse_id uuid,
  p_packaged_on date default current_date, p_expiry_date date default null, p_lot_code text default null)
returns uuid
language plpgsql set search_path = '' as $$
declare
  v_lot_id   uuid;
  v_inv_id   uuid;
  v_shelf    integer;
  v_status   public.batch_status;
begin
  select pb.status, p.shelf_life_days into v_status, v_shelf
    from public.production_batch pb join public.product p on p.id = pb.product_id
   where pb.id = p_batch_id for update of pb;
  if not found then raise exception 'batch % not found', p_batch_id using errcode = 'no_data_found'; end if;
  if v_status in ('rejected','on_hold') then
    raise exception 'cannot pack a % batch', v_status using errcode = 'check_violation';
  end if;

  insert into public.finished_lot (lot_code, batch_id, quantity_units, packaged_on, expiry_date)
  values (coalesce(p_lot_code, public.next_code('FL')), p_batch_id, p_units, p_packaged_on,
          coalesce(p_expiry_date, p_packaged_on + v_shelf))
  returning id into v_lot_id;

  insert into public.inventory (warehouse_id, finished_lot_id) values (p_warehouse_id, v_lot_id)
  returning id into v_inv_id;
  insert into public.inventory_movement (inventory_id, movement_type, quantity_delta, reason)
  values (v_inv_id, 'receipt', p_units, 'Production receipt');

  update public.production_batch
     set status = 'completed', completed_at = coalesce(completed_at, now())
   where id = p_batch_id and status in ('planned','in_progress');
  return v_lot_id;
end $$;

-- ---------------------------------------------------------------------------
-- TX: transfer stock between warehouses (both rows locked in id order)
-- ---------------------------------------------------------------------------
create or replace function public.transfer_inventory(
  p_finished_lot_id uuid, p_from_warehouse uuid, p_to_warehouse uuid, p_units integer, p_reason text default 'Stock rebalancing')
returns void
language plpgsql set search_path = '' as $$
declare
  v_from uuid; v_to uuid;
begin
  if p_from_warehouse = p_to_warehouse then
    raise exception 'source and destination warehouse must differ' using errcode = 'check_violation';
  end if;
  if p_units is null or p_units <= 0 then
    raise exception 'units must be positive' using errcode = 'check_violation';
  end if;
  select id into v_from from public.inventory where finished_lot_id = p_finished_lot_id and warehouse_id = p_from_warehouse;
  if v_from is null then raise exception 'lot is not stocked in the source warehouse' using errcode = 'no_data_found'; end if;

  insert into public.inventory (warehouse_id, finished_lot_id) values (p_to_warehouse, p_finished_lot_id)
  on conflict (warehouse_id, finished_lot_id) do nothing;
  select id into v_to from public.inventory where finished_lot_id = p_finished_lot_id and warehouse_id = p_to_warehouse;

  perform 1 from public.inventory where id in (v_from, v_to) order by id for update;

  insert into public.inventory_movement (inventory_id, movement_type, quantity_delta, reason)
  values (v_from, 'transfer_out', -p_units, p_reason),
         (v_to,   'transfer_in',   p_units, p_reason);
end $$;

-- ---------------------------------------------------------------------------
-- TX: stock adjustment / damage write-off
-- ---------------------------------------------------------------------------
create or replace function public.adjust_inventory(
  p_inventory_id uuid, p_delta integer, p_reason text, p_type public.movement_type default 'adjustment')
returns void
language plpgsql set search_path = '' as $$
begin
  if p_type not in ('adjustment','damage') then
    raise exception 'use adjust_inventory only for adjustments or damage' using errcode = 'check_violation';
  end if;
  insert into public.inventory_movement (inventory_id, movement_type, quantity_delta, reason)
  values (p_inventory_id, p_type, case when p_type = 'damage' then -abs(p_delta) else p_delta end, p_reason);
end $$;

-- ---------------------------------------------------------------------------
-- TX: create a planned shipment
-- p_items = [{"finished_lot_id": uuid, "units": int}, ...]
-- ---------------------------------------------------------------------------
create or replace function public.create_shipment(
  p_origin_warehouse_id uuid, p_retailer_id uuid, p_carrier text, p_vehicle_no text,
  p_planned_dispatch_at timestamptz, p_expected_arrival_at timestamptz, p_items jsonb,
  p_is_refrigerated boolean default false, p_min_temp_c numeric default null, p_max_temp_c numeric default null)
returns uuid
language plpgsql set search_path = '' as $$
declare
  v_id uuid; v_item record; v_avail integer;
begin
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'a shipment needs at least one item' using errcode = 'check_violation';
  end if;
  insert into public.shipment (shipment_code, origin_warehouse_id, retailer_id, carrier, vehicle_no,
                               is_refrigerated, min_temp_c, max_temp_c, planned_dispatch_at, expected_arrival_at)
  values (public.next_code('SH'), p_origin_warehouse_id, p_retailer_id, p_carrier, p_vehicle_no,
          p_is_refrigerated, p_min_temp_c, p_max_temp_c, p_planned_dispatch_at, p_expected_arrival_at)
  returning id into v_id;

  for v_item in select (e ->> 'finished_lot_id')::uuid lot_id, sum((e ->> 'units')::int) units
                  from jsonb_array_elements(p_items) e group by 1 order by 1 loop
    v_avail := public.lot_available_units(v_item.lot_id, p_origin_warehouse_id);
    if v_avail < v_item.units then
      raise exception 'lot % has only % saleable units in the origin warehouse', v_item.lot_id, v_avail
        using errcode = 'check_violation';
    end if;
    insert into public.shipment_item (shipment_id, finished_lot_id, quantity_units) values (v_id, v_item.lot_id, v_item.units);
  end loop;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- TX: dispatch — decrements stock for every item or for none
-- ---------------------------------------------------------------------------
create or replace function public.dispatch_shipment(p_shipment_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_ship public.shipment%rowtype;
  v_item record;
begin
  select * into v_ship from public.shipment where id = p_shipment_id for update;   -- one dispatcher at a time
  if not found then raise exception 'shipment not found' using errcode = 'no_data_found'; end if;
  if v_ship.status <> 'planned' then
    raise exception 'shipment % is already %', v_ship.shipment_code, v_ship.status using errcode = 'check_violation';
  end if;

  for v_item in
    select si.quantity_units, i.id as inventory_id
      from public.shipment_item si
      left join public.inventory i on i.finished_lot_id = si.finished_lot_id and i.warehouse_id = v_ship.origin_warehouse_id
     where si.shipment_id = p_shipment_id
     order by i.id                                   -- deterministic lock order
  loop
    if v_item.inventory_id is null then
      raise exception 'a lot on shipment % is not stocked at its origin warehouse', v_ship.shipment_code
        using errcode = 'check_violation';
    end if;
    insert into public.inventory_movement (inventory_id, movement_type, quantity_delta, shipment_id, reason)
    values (v_item.inventory_id, 'dispatch', -v_item.quantity_units, p_shipment_id, 'Shipment ' || v_ship.shipment_code);
  end loop;

  update public.shipment set status = 'in_transit', dispatched_at = now() where id = p_shipment_id;
end $$;

create or replace function public.update_shipment_status(
  p_shipment_id uuid, p_status public.shipment_status, p_at timestamptz default now())
returns void
language plpgsql set search_path = '' as $$
declare v_old public.shipment_status;
begin
  select status into v_old from public.shipment where id = p_shipment_id for update;
  if not found then raise exception 'shipment not found' using errcode = 'no_data_found'; end if;
  if p_status = 'in_transit' and v_old = 'planned' then
    raise exception 'use dispatch_shipment to dispatch' using errcode = 'check_violation';
  end if;
  if not ((v_old in ('in_transit','delayed') and p_status in ('delivered','delayed','in_transit'))
       or (v_old = 'planned' and p_status = 'cancelled')) then
    raise exception 'invalid shipment transition % -> %', v_old, p_status using errcode = 'check_violation';
  end if;
  update public.shipment
     set status = p_status,
         delivered_at = case when p_status = 'delivered' then p_at else delivered_at end
   where id = p_shipment_id;
end $$;

-- ---------------------------------------------------------------------------
-- Traceability
-- ---------------------------------------------------------------------------
-- Forward: ingredient lot -> batches -> finished lots -> stock / shipments -> retailers
create or replace function public.trace_forward(p_ingredient_lot_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  with src as (
    select il.*, i.name ingredient_name, i.unit, s.name supplier_name, s.supplier_code,
           f.name farm_name, f.farm_code, f.district farm_district, fa.name factory_name
      from public.ingredient_lot il
      join public.ingredient i on i.id = il.ingredient_id
      join public.supplier s on s.id = il.supplier_id
      join public.farm f on f.id = il.farm_id
      join public.factory fa on fa.id = il.factory_id
     where il.id = p_ingredient_lot_id),
  batches as (
    select pb.id, pb.batch_code, pb.started_at, pb.completed_at, pb.status, bi.quantity_used,
           p.id product_id, p.name product_name, p.sku, fa.name factory_name
      from public.batch_input bi
      join public.production_batch pb on pb.id = bi.batch_id
      join public.product p on p.id = pb.product_id
      join public.factory fa on fa.id = pb.factory_id
     where bi.ingredient_lot_id = p_ingredient_lot_id),
  lots as (
    select fl.id, fl.lot_code, fl.batch_id, fl.quantity_units, fl.packaged_on, fl.expiry_date, fl.status
      from public.finished_lot fl where fl.batch_id in (select id from batches)),
  stock as (
    select i.id, i.finished_lot_id, i.quantity_on_hand, i.status, w.id warehouse_id, w.name warehouse_name, w.warehouse_code
      from public.inventory i join public.warehouse w on w.id = i.warehouse_id
     where i.finished_lot_id in (select id from lots)),
  ships as (
    select s.id, s.shipment_code, s.status, s.dispatched_at, s.delivered_at, s.origin_warehouse_id,
           si.finished_lot_id, si.quantity_units, r.id retailer_id, r.name retailer_name, r.city retailer_city
      from public.shipment_item si
      join public.shipment s on s.id = si.shipment_id
      join public.retailer r on r.id = s.retailer_id
     where si.finished_lot_id in (select id from lots) and s.status <> 'cancelled')
  select jsonb_build_object(
    'direction', 'forward',
    'source', (select to_jsonb(src) from src),
    'batches', coalesce((select jsonb_agg(to_jsonb(b) order by b.started_at) from batches b), '[]'),
    'finished_lots', coalesce((select jsonb_agg(to_jsonb(l) order by l.packaged_on) from lots l), '[]'),
    'inventory', coalesce((select jsonb_agg(to_jsonb(st)) from stock st), '[]'),
    'shipments', coalesce((select jsonb_agg(to_jsonb(sh) order by sh.dispatched_at nulls last) from ships sh), '[]'),
    'tests', coalesce((select jsonb_agg(to_jsonb(q) order by q.tested_at)
                         from public.quality_test q where q.ingredient_lot_id = p_ingredient_lot_id), '[]'))
  where exists (select 1 from src)
$$;

-- Backward: finished lot -> batch -> inputs -> ingredient lots -> suppliers & farms (+ tests)
create or replace function public.trace_backward(p_finished_lot_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  with src as (
    select fl.*, pb.batch_code, pb.started_at, pb.completed_at, pb.supervisor_name, pb.line_no,
           p.id product_id, p.name product_name, p.sku, p.category, fa.id factory_id, fa.name factory_name, fa.city factory_city
      from public.finished_lot fl
      join public.production_batch pb on pb.id = fl.batch_id
      join public.product p on p.id = pb.product_id
      join public.factory fa on fa.id = pb.factory_id
     where fl.id = p_finished_lot_id),
  inputs as (
    select il.id, il.lot_code, il.harvest_date, il.received_date, il.status, bi.quantity_used,
           i.name ingredient_name, i.unit, i.is_allergen,
           s.id supplier_id, s.name supplier_name, s.supplier_code,
           f.id farm_id, f.name farm_name, f.farm_code, f.district farm_district, f.latitude, f.longitude, f.certification
      from public.batch_input bi
      join public.ingredient_lot il on il.id = bi.ingredient_lot_id
      join public.ingredient i on i.id = il.ingredient_id
      join public.supplier s on s.id = il.supplier_id
      join public.farm f on f.id = il.farm_id
     where bi.batch_id = (select batch_id from src))
  select jsonb_build_object(
    'direction', 'backward',
    'source', (select to_jsonb(src) from src),
    'inputs', coalesce((select jsonb_agg(to_jsonb(x) order by x.ingredient_name) from inputs x), '[]'),
    'tests', coalesce((select jsonb_agg(to_jsonb(q) order by q.tested_at)
                         from public.quality_test q
                        where q.finished_lot_id = p_finished_lot_id
                           or q.ingredient_lot_id in (select id from inputs)), '[]'),
    'recalls', coalesce((select jsonb_agg(jsonb_build_object('recall_code', r.recall_code, 'status', r.status,
                                                             'severity', r.severity, 'title', r.title))
                           from public.recall_lot rl join public.recall r on r.id = rl.recall_id
                          where rl.finished_lot_id = p_finished_lot_id), '[]'))
  where exists (select 1 from src)
$$;

-- Universal search used by the explorer: returns typed matches
create or replace function public.trace_search(p_query text) returns table (kind text, id uuid, code text, label text)
language sql stable set search_path = '' as $$
  with q as (select '%' || trim(p_query) || '%' as pat)
  select * from (
    select 'ingredient_lot', il.id, il.lot_code, i.name || ' · ' || s.name
      from public.ingredient_lot il join public.ingredient i on i.id = il.ingredient_id
      join public.supplier s on s.id = il.supplier_id, q
     where il.lot_code ilike q.pat or i.name ilike q.pat or s.name ilike q.pat
    union all
    select 'finished_lot', fl.id, fl.lot_code, p.name
      from public.finished_lot fl join public.production_batch pb on pb.id = fl.batch_id
      join public.product p on p.id = pb.product_id, q
     where fl.lot_code ilike q.pat or p.name ilike q.pat or p.sku ilike q.pat
    union all
    select 'production_batch', pb.id, pb.batch_code, p.name
      from public.production_batch pb join public.product p on p.id = pb.product_id, q
     where pb.batch_code ilike q.pat
    union all
    select 'shipment', s.id, s.shipment_code, r.name
      from public.shipment s join public.retailer r on r.id = s.retailer_id, q
     where s.shipment_code ilike q.pat or r.name ilike q.pat
  ) m(kind, id, code, label)
  order by code desc
  limit 40
$$;

-- ---------------------------------------------------------------------------
-- Recall engine
-- ---------------------------------------------------------------------------
-- Affected finished lots for a source. units_scope is NULL for whole-lot scope
-- (ingredient / finished-lot hazards) and the shipped units for a cold-chain shipment.
create or replace function public.recall_affected_lots(p_source_type text, p_source_id uuid)
returns table (finished_lot_id uuid, units_scope integer)
language plpgsql stable set search_path = '' as $$
begin
  if p_source_type = 'ingredient_lot' then
    return query select distinct fl.id, null::integer
      from public.batch_input bi join public.finished_lot fl on fl.batch_id = bi.batch_id
     where bi.ingredient_lot_id = p_source_id;
  elsif p_source_type = 'finished_lot' then
    -- a defective lot implicates its whole production batch (sibling lots share the same run)
    return query select fl.id, null::integer from public.finished_lot fl
     where fl.batch_id = (select batch_id from public.finished_lot where id = p_source_id);
  elsif p_source_type = 'shipment' then
    return query select si.finished_lot_id, si.quantity_units from public.shipment_item si where si.shipment_id = p_source_id;
  else
    raise exception 'unknown source type %', p_source_type using errcode = 'invalid_parameter_value';
  end if;
end $$;

create or replace function public.recall_impact(p_source_type text, p_source_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  with aff as (select * from public.recall_affected_lots(p_source_type, p_source_id)),
  lots as (
    select fl.id, fl.lot_code, fl.status, fl.quantity_units, fl.expiry_date, fl.packaged_on,
           coalesce(a.units_scope, fl.quantity_units) units_affected,
           pb.id batch_id, pb.batch_code, p.name product_name, p.sku, fa.name factory_name
      from aff a join public.finished_lot fl on fl.id = a.finished_lot_id
      join public.production_batch pb on pb.id = fl.batch_id
      join public.product p on p.id = pb.product_id
      join public.factory fa on fa.id = pb.factory_id),
  stock as (
    select i.id inventory_id, i.finished_lot_id, l.lot_code, w.id warehouse_id, w.name warehouse_name, w.city,
           i.quantity_on_hand, i.status
      from public.inventory i join lots l on l.id = i.finished_lot_id
      join public.warehouse w on w.id = i.warehouse_id
     where p_source_type <> 'shipment' and i.quantity_on_hand > 0),
  ships as (
    select s.id shipment_id, s.shipment_code, s.status, s.dispatched_at, s.delivered_at, si.finished_lot_id,
           l.lot_code, si.quantity_units, r.id retailer_id, r.name retailer_name, r.city retailer_city
      from public.shipment_item si join lots l on l.id = si.finished_lot_id
      join public.shipment s on s.id = si.shipment_id
      join public.retailer r on r.id = s.retailer_id
     where s.status <> 'cancelled' and (p_source_type <> 'shipment' or s.id = p_source_id))
  select jsonb_build_object(
    'source_type', p_source_type, 'source_id', p_source_id,
    'batches', coalesce((select jsonb_agg(distinct jsonb_build_object('id', batch_id, 'batch_code', batch_code,
                          'product_name', product_name, 'factory_name', factory_name)) from lots), '[]'),
    'finished_lots', coalesce((select jsonb_agg(to_jsonb(l) order by l.lot_code) from lots l), '[]'),
    'inventory', coalesce((select jsonb_agg(to_jsonb(s) order by s.warehouse_name) from stock s), '[]'),
    'shipments', coalesce((select jsonb_agg(to_jsonb(x) order by x.dispatched_at nulls last) from ships x), '[]'),
    'retailers', coalesce((select jsonb_agg(distinct jsonb_build_object('id', retailer_id, 'name', retailer_name, 'city', retailer_city))
                             from ships), '[]'),
    'totals', jsonb_build_object(
      'batches', (select count(distinct batch_id) from lots),
      'finished_lots', (select count(*) from lots),
      'units_affected', (select coalesce(sum(units_affected), 0) from lots),
      'units_in_warehouses', (select coalesce(sum(quantity_on_hand), 0) from stock),
      'warehouses', (select count(distinct warehouse_id) from stock),
      'shipments', (select count(distinct shipment_id) from ships),
      'units_shipped', (select coalesce(sum(quantity_units), 0) from ships),
      'retailers', (select count(distinct retailer_id) from ships)))
$$;

-- TX: open an investigation (recall in status "investigating")
create or replace function public.open_recall_investigation(
  p_title text, p_hazard public.hazard_type, p_severity public.severity_level, p_description text,
  p_source_type text, p_source_id uuid, p_quality_test_id uuid default null, p_is_simulation boolean default false)
returns uuid
language plpgsql set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.recall (recall_code, title, hazard_type, severity, description,
                             source_ingredient_lot_id, source_finished_lot_id, source_shipment_id,
                             quality_test_id, is_simulation, opened_by)
  values (public.next_code('RC'), p_title, p_hazard, p_severity, p_description,
          case when p_source_type = 'ingredient_lot' then p_source_id end,
          case when p_source_type = 'finished_lot'   then p_source_id end,
          case when p_source_type = 'shipment'       then p_source_id end,
          p_quality_test_id, p_is_simulation, auth.uid())
  returning id into v_id;

  -- the contaminated ingredient lot itself is taken out of use immediately
  if p_source_type = 'ingredient_lot' then
    update public.ingredient_lot set status = 'quarantined' where id = p_source_id and status in ('pending','accepted');
  end if;
  return v_id;
end $$;

-- TX: confirm → snapshot affected lots, quarantine stock (trigger), activate
create or replace function public.confirm_recall(p_recall_id uuid) returns integer
language plpgsql set search_path = '' as $$
declare
  v_rec   public.recall%rowtype;
  v_type  text; v_src uuid; v_count integer;
begin
  select * into v_rec from public.recall where id = p_recall_id for update;
  if not found then raise exception 'recall not found' using errcode = 'no_data_found'; end if;
  if v_rec.status <> 'investigating' then
    raise exception 'recall % is already %', v_rec.recall_code, v_rec.status using errcode = 'check_violation';
  end if;
  v_type := case when v_rec.source_ingredient_lot_id is not null then 'ingredient_lot'
                 when v_rec.source_finished_lot_id   is not null then 'finished_lot' else 'shipment' end;
  v_src  := coalesce(v_rec.source_ingredient_lot_id, v_rec.source_finished_lot_id, v_rec.source_shipment_id);

  -- lock the affected stock rows before the quarantine trigger touches them
  perform 1 from public.inventory i
   where i.finished_lot_id in (select finished_lot_id from public.recall_affected_lots(v_type, v_src))
   order by i.id for update;

  insert into public.recall_lot (recall_id, finished_lot_id, units_at_recall)
  select p_recall_id, a.finished_lot_id, coalesce(a.units_scope, fl.quantity_units)
    from public.recall_affected_lots(v_type, v_src) a
    join public.finished_lot fl on fl.id = a.finished_lot_id
  on conflict do nothing;
  get diagnostics v_count = row_count;

  if v_count = 0 then
    raise exception 'no finished lots are affected — nothing to recall' using errcode = 'check_violation';
  end if;

  update public.recall set status = 'active', activated_at = now() where id = p_recall_id;
  return v_count;
end $$;

create or replace function public.record_recall_recovery(p_recall_id uuid, p_finished_lot_id uuid, p_units integer)
returns void
language plpgsql set search_path = '' as $$
declare v_status public.recall_status;
begin
  select status into v_status from public.recall where id = p_recall_id;
  if v_status is distinct from 'active' then
    raise exception 'recoveries can only be recorded on an active recall' using errcode = 'check_violation';
  end if;
  update public.recall_lot
     set units_recovered = units_recovered + p_units
   where recall_id = p_recall_id and finished_lot_id = p_finished_lot_id;
  if not found then raise exception 'lot is not part of this recall' using errcode = 'no_data_found'; end if;
end $$;

create or replace function public.close_recall(p_recall_id uuid, p_outcome public.recall_status) returns void
language plpgsql set search_path = '' as $$
declare v_status public.recall_status;
begin
  select status into v_status from public.recall where id = p_recall_id for update;
  if p_outcome = 'completed' and v_status = 'active' then
    update public.recall set status = 'completed', closed_at = now() where id = p_recall_id;
  elsif p_outcome = 'cancelled' and v_status = 'investigating' then
    update public.recall set status = 'cancelled', closed_at = now() where id = p_recall_id;
  else
    raise exception 'cannot move recall from % to %', v_status, p_outcome using errcode = 'check_violation';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Monitoring & analytics
-- ---------------------------------------------------------------------------
create or replace function public.expiring_lots(p_days integer default 14)
returns table (finished_lot_id uuid, lot_code text, product_name text, warehouse_name text,
               quantity_on_hand integer, expiry_date date, days_left integer)
language sql stable set search_path = '' as $$
  select fl.id, fl.lot_code, p.name, w.name, i.quantity_on_hand, fl.expiry_date, (fl.expiry_date - current_date)
    from public.inventory i
    join public.finished_lot fl on fl.id = i.finished_lot_id
    join public.production_batch pb on pb.id = fl.batch_id
    join public.product p on p.id = pb.product_id
    join public.warehouse w on w.id = i.warehouse_id
   where i.quantity_on_hand > 0 and fl.expiry_date <= current_date + p_days
   order by fl.expiry_date, fl.lot_code
$$;

create or replace function public.batch_reconciliation(p_batch_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  with b as (select pb.*, p.name product_name from public.production_batch pb
               join public.product p on p.id = pb.product_id where pb.id = p_batch_id),
  outp as (select coalesce(sum(quantity_units), 0) produced, count(*) lots
             from public.finished_lot where batch_id = p_batch_id),
  shipped as (select coalesce(sum(si.quantity_units), 0) units from public.shipment_item si
               join public.shipment s on s.id = si.shipment_id
               join public.finished_lot fl on fl.id = si.finished_lot_id
              where fl.batch_id = p_batch_id and s.status in ('in_transit','delayed','delivered')),
  onhand as (select coalesce(sum(i.quantity_on_hand), 0) units from public.inventory i
               join public.finished_lot fl on fl.id = i.finished_lot_id where fl.batch_id = p_batch_id),
  written_off as (select coalesce(-sum(m.quantity_delta), 0) units from public.inventory_movement m
                   join public.inventory i on i.id = m.inventory_id
                   join public.finished_lot fl on fl.id = i.finished_lot_id
                  where fl.batch_id = p_batch_id and m.movement_type in ('damage','adjustment'))
  select jsonb_build_object(
    'batch_code', b.batch_code, 'product_name', b.product_name, 'planned_units', b.planned_units,
    'produced_units', outp.produced, 'finished_lots', outp.lots,
    'yield_pct', round(100.0 * outp.produced / b.planned_units, 2),
    'shipped_units', shipped.units, 'on_hand_units', onhand.units, 'written_off_units', written_off.units,
    'unaccounted_units', outp.produced - shipped.units - onhand.units - written_off.units,
    'inputs', coalesce((select jsonb_agg(jsonb_build_object('lot_code', il.lot_code, 'ingredient', i.name,
                          'quantity_used', bi.quantity_used, 'unit', i.unit) order by i.name)
                        from public.batch_input bi join public.ingredient_lot il on il.id = bi.ingredient_lot_id
                        join public.ingredient i on i.id = il.ingredient_id where bi.batch_id = p_batch_id), '[]'))
  from b, outp, shipped, onhand, written_off
$$;

-- Supplier scorecard (explainable; formula documented in docs/01 §7.5)
create or replace function public.supplier_scorecard()
returns table (supplier_id uuid, supplier_code text, supplier_name text, lots integer, tests integer,
               failed_tests integer, rejected_lots integer, late_deliveries integer, delivered_lots integer,
               qty_discrepancy_pct numeric, incidents integer,
               quality_penalty numeric, rejection_penalty numeric, delay_penalty numeric,
               discrepancy_penalty numeric, incident_penalty numeric, score numeric)
language sql stable set search_path = '' as $$
  with base as (
    select s.id, s.supplier_code, s.name,
      count(il.id)::int lots,
      (select count(*) from public.quality_test q join public.ingredient_lot x on x.id = q.ingredient_lot_id
        where x.supplier_id = s.id and q.result <> 'pending')::int tests,
      (select count(*) from public.quality_test q join public.ingredient_lot x on x.id = q.ingredient_lot_id
        where x.supplier_id = s.id and q.result = 'fail')::int failed_tests,
      count(il.id) filter (where il.status = 'rejected')::int rejected_lots,
      count(il.id) filter (where il.received_date > il.promised_date)::int late_deliveries,
      count(il.id) filter (where il.received_date is not null)::int delivered_lots,
      coalesce(sum(abs(il.quantity_ordered - il.quantity_received)) filter (where il.received_date is not null), 0) qty_diff,
      coalesce(sum(il.quantity_ordered) filter (where il.received_date is not null), 0) qty_ordered,
      (select count(*) from public.recall r join public.ingredient_lot x on x.id = r.source_ingredient_lot_id
        where x.supplier_id = s.id and r.status <> 'cancelled' and not r.is_simulation)::int incidents
    from public.supplier s left join public.ingredient_lot il on il.supplier_id = s.id
    group by s.id),
  pen as (
    select b.*,
      round(35.0 * b.failed_tests / nullif(b.tests, 0), 2)              qp,
      round(25.0 * b.rejected_lots / nullif(b.lots, 0), 2)              rp,
      round(20.0 * b.late_deliveries / nullif(b.delivered_lots, 0), 2)  dp,
      round(10.0 * b.qty_diff / nullif(b.qty_ordered, 0), 2)            qd,
      round(10.0 * least(1, b.incidents / 3.0), 2)                      ip
    from base b)
  select id, supplier_code, name, lots, tests, failed_tests, rejected_lots, late_deliveries, delivered_lots,
         round(100.0 * qty_diff / nullif(qty_ordered, 0), 2), incidents,
         coalesce(qp, 0), coalesce(rp, 0), coalesce(dp, 0), coalesce(qd, 0), ip,
         greatest(0, least(100, round(100 - coalesce(qp,0) - coalesce(rp,0) - coalesce(dp,0) - coalesce(qd,0) - ip, 1)))
    from pen
$$;

-- ---------------------------------------------------------------------------
-- Public, non-confidential endpoints (the only SECURITY DEFINER functions granted to anon)
-- ---------------------------------------------------------------------------
create or replace function public.verify_product(p_qr_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'lot_code', fl.lot_code,
    'product_name', p.name, 'category', p.category, 'sku', p.sku,
    'net_quantity', p.net_quantity, 'net_unit', p.net_unit, 'description', p.description,
    'manufactured_at', fa.name, 'manufactured_city', fa.city,
    'production_date', fl.packaged_on, 'expiry_date', fl.expiry_date,
    'is_expired', fl.expiry_date < current_date,
    'quality_status', case
        when exists (select 1 from public.quality_test q where q.finished_lot_id = fl.id and q.result = 'fail') then 'failed'
        when exists (select 1 from public.quality_test q where q.finished_lot_id = fl.id and q.result = 'pass') then 'certified'
        else 'pending' end,
    -- origin is disclosed at district level only (no supplier names, quantities or prices)
    'ingredient_origins', (select coalesce(jsonb_agg(distinct jsonb_build_object(
          'ingredient', i.name, 'district', f.district, 'state', f.state, 'certification', f.certification)), '[]')
        from public.batch_input bi join public.ingredient_lot il on il.id = bi.ingredient_lot_id
        join public.ingredient i on i.id = il.ingredient_id join public.farm f on f.id = il.farm_id
        where bi.batch_id = fl.batch_id),
    'allergens', (select coalesce(jsonb_agg(distinct i.allergen_note) filter (where i.is_allergen), '[]')
        from public.batch_input bi join public.ingredient_lot il on il.id = bi.ingredient_lot_id
        join public.ingredient i on i.id = il.ingredient_id where bi.batch_id = fl.batch_id),
    'timeline', jsonb_build_array(
        jsonb_build_object('stage', 'harvest', 'date', (select min(il.harvest_date) from public.batch_input bi
             join public.ingredient_lot il on il.id = bi.ingredient_lot_id where bi.batch_id = fl.batch_id)),
        jsonb_build_object('stage', 'production', 'date', pb.started_at::date),
        jsonb_build_object('stage', 'packaged', 'date', fl.packaged_on),
        jsonb_build_object('stage', 'quality_checked', 'date', (select max(q.tested_at)::date
             from public.quality_test q where q.finished_lot_id = fl.id)),
        jsonb_build_object('stage', 'distributed', 'date', (select min(s.dispatched_at)::date from public.shipment_item si
             join public.shipment s on s.id = si.shipment_id where si.finished_lot_id = fl.id))),
    'recall', (select jsonb_build_object('recall_code', r.recall_code, 'title', r.title, 'severity', r.severity,
                                         'status', r.status, 'since', r.activated_at::date)
                 from public.recall_lot rl join public.recall r on r.id = rl.recall_id
                where rl.finished_lot_id = fl.id and r.status = 'active' and not r.is_simulation
                order by r.activated_at desc limit 1),
    'status', case when fl.status = 'recalled' then 'recalled'
                   when fl.status in ('on_hold','quarantined') then 'under_review'
                   when fl.expiry_date < current_date then 'expired' else 'safe' end)
  from public.finished_lot fl
  join public.production_batch pb on pb.id = fl.batch_id
  join public.product p on p.id = pb.product_id
  join public.factory fa on fa.id = pb.factory_id
  where fl.qr_token = p_qr_token
$$;

create or replace function public.public_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'farms', (select count(*) from public.farm),
    'suppliers', (select count(*) from public.supplier where status = 'active'),
    'ingredient_lots', (select count(*) from public.ingredient_lot),
    'finished_lots', (select count(*) from public.finished_lot),
    'units_traced', (select coalesce(sum(quantity_units), 0) from public.finished_lot),
    'retailers', (select count(*) from public.retailer),
    'quality_tests', (select count(*) from public.quality_test),
    'shipments', (select count(*) from public.shipment where status <> 'cancelled'))
$$;

-- a lightweight public product network for the landing-page / 3D preview (names + counts only)
create or replace function public.public_network() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'farms', (select jsonb_agg(jsonb_build_object('code', farm_code, 'name', name, 'district', district,
                     'lat', latitude, 'lng', longitude) order by farm_code) from public.farm),
    'factories', (select jsonb_agg(jsonb_build_object('code', factory_code, 'name', name, 'city', city) order by factory_code) from public.factory),
    'warehouses', (select jsonb_agg(jsonb_build_object('code', warehouse_code, 'name', name, 'city', city, 'type', storage_type) order by warehouse_code) from public.warehouse),
    'retailers', (select jsonb_agg(jsonb_build_object('code', retailer_code, 'name', name, 'city', city) order by retailer_code) from public.retailer))
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.verify_product(uuid), public.public_stats(), public.public_network() to anon, authenticated;
grant usage on sequence public.doc_number_seq to authenticated;
