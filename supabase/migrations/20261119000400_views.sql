-- =============================================================================
-- FoodTrace — 0400 views (security_invoker: the querying user's RLS applies)
-- =============================================================================

create view public.v_active_recalls with (security_invoker = true) as
select r.id, r.recall_code, r.title, r.hazard_type, r.severity, r.status, r.is_simulation,
       r.opened_at, r.activated_at,
       case when r.source_ingredient_lot_id is not null then 'ingredient_lot'
            when r.source_finished_lot_id   is not null then 'finished_lot' else 'shipment' end as source_type,
       coalesce(il.lot_code, fl.lot_code, sh.shipment_code) as source_code,
       count(rl.finished_lot_id)::int                 as lots_affected,
       coalesce(sum(rl.units_at_recall), 0)::int       as units_affected,
       coalesce(sum(rl.units_recovered), 0)::int       as units_recovered,
       round(100.0 * coalesce(sum(rl.units_recovered), 0) / nullif(sum(rl.units_at_recall), 0), 1) as recovery_pct
  from public.recall r
  left join public.ingredient_lot il on il.id = r.source_ingredient_lot_id
  left join public.finished_lot fl   on fl.id = r.source_finished_lot_id
  left join public.shipment sh       on sh.id = r.source_shipment_id
  left join public.recall_lot rl     on rl.recall_id = r.id
 where r.status in ('investigating','active')
 group by r.id, il.lot_code, fl.lot_code, sh.shipment_code;

create view public.v_recall_summary with (security_invoker = true) as
select r.id, r.recall_code, r.title, r.hazard_type, r.severity, r.status, r.is_simulation,
       r.opened_at, r.activated_at, r.closed_at,
       count(rl.finished_lot_id)::int            as lots_affected,
       coalesce(sum(rl.units_at_recall), 0)::int  as units_affected,
       coalesce(sum(rl.units_recovered), 0)::int  as units_recovered
  from public.recall r left join public.recall_lot rl on rl.recall_id = r.id
 group by r.id;

create view public.v_expiring_inventory with (security_invoker = true) as
select i.id as inventory_id, fl.id as finished_lot_id, fl.lot_code, p.id as product_id, p.name as product_name,
       w.id as warehouse_id, w.name as warehouse_name, i.quantity_on_hand, i.status as inventory_status,
       fl.expiry_date, (fl.expiry_date - current_date) as days_left,
       case when fl.expiry_date < current_date then 'expired'
            when fl.expiry_date <= current_date + 7 then 'critical'
            else 'warning' end as urgency
  from public.inventory i
  join public.finished_lot fl     on fl.id = i.finished_lot_id
  join public.production_batch pb on pb.id = fl.batch_id
  join public.product p           on p.id = pb.product_id
  join public.warehouse w         on w.id = i.warehouse_id
 where i.quantity_on_hand > 0 and fl.expiry_date <= current_date + 30;

create view public.v_supplier_performance with (security_invoker = true) as
select * from public.supplier_scorecard();

create view public.v_warehouse_inventory_summary with (security_invoker = true) as
select w.id as warehouse_id, w.warehouse_code, w.name, w.city, w.storage_type, w.capacity_units,
       coalesce(sum(i.quantity_on_hand), 0)::int                                                as units_on_hand,
       coalesce(sum(i.quantity_on_hand) filter (where i.status = 'available'), 0)::int          as units_available,
       coalesce(sum(i.quantity_on_hand) filter (where i.status = 'quarantined'), 0)::int        as units_quarantined,
       coalesce(sum(i.quantity_on_hand) filter (where i.status = 'hold'), 0)::int               as units_on_hold,
       coalesce(sum(i.quantity_on_hand) filter (where fl.expiry_date < current_date), 0)::int   as units_expired,
       count(i.id) filter (where i.quantity_on_hand > 0)::int                                    as lots_in_stock,
       round(100.0 * coalesce(sum(i.quantity_on_hand), 0) / w.capacity_units, 1)                 as utilisation_pct
  from public.warehouse w
  left join public.inventory i     on i.warehouse_id = w.id
  left join public.finished_lot fl on fl.id = i.finished_lot_id
 group by w.id;

create view public.v_production_batch_history with (security_invoker = true) as
select pb.id, pb.batch_code, pb.status, pb.started_at, pb.completed_at, pb.planned_units, pb.line_no, pb.supervisor_name,
       p.id as product_id, p.name as product_name, p.sku, p.category,
       fa.id as factory_id, fa.name as factory_name,
       coalesce(o.units, 0)::int as produced_units,
       coalesce(o.lots, 0)::int  as finished_lots,
       round(100.0 * coalesce(o.units, 0) / pb.planned_units, 1) as yield_pct,
       (select count(*) from public.batch_input bi where bi.batch_id = pb.id)::int as input_lots
  from public.production_batch pb
  join public.product p  on p.id = pb.product_id
  join public.factory fa on fa.id = pb.factory_id
  left join lateral (select sum(fl.quantity_units) units, count(*) lots
                       from public.finished_lot fl where fl.batch_id = pb.id) o on true;

create view public.v_failed_quality_tests with (security_invoker = true) as
select q.id, q.test_code, q.test_type, q.parameter, q.measured_value, q.unit, q.lower_limit, q.upper_limit,
       q.lab_name, q.inspector_name, q.tested_at,
       case when q.ingredient_lot_id is not null then 'ingredient_lot' else 'finished_lot' end as subject_type,
       coalesce(il.lot_code, fl.lot_code) as subject_code,
       coalesce(i.name, p.name)           as subject_name,
       s.name                              as supplier_name,
       (select r.recall_code from public.recall r where r.quality_test_id = q.id order by r.opened_at desc limit 1) as linked_recall
  from public.quality_test q
  left join public.ingredient_lot il   on il.id = q.ingredient_lot_id
  left join public.ingredient i        on i.id = il.ingredient_id
  left join public.supplier s          on s.id = il.supplier_id
  left join public.finished_lot fl     on fl.id = q.finished_lot_id
  left join public.production_batch pb on pb.id = fl.batch_id
  left join public.product p           on p.id = pb.product_id
 where q.result = 'fail';

create view public.v_shipment_tracking with (security_invoker = true) as
select s.id, s.shipment_code, s.status, s.carrier, s.vehicle_no, s.is_refrigerated, s.min_temp_c, s.max_temp_c,
       s.planned_dispatch_at, s.dispatched_at, s.expected_arrival_at, s.delivered_at,
       w.id as warehouse_id, w.name as warehouse_name, w.city as origin_city,
       r.id as retailer_id, r.name as retailer_name, r.city as destination_city,
       (select coalesce(sum(si.quantity_units), 0) from public.shipment_item si where si.shipment_id = s.id)::int as units,
       (select count(*) from public.shipment_item si where si.shipment_id = s.id)::int as lots,
       case when s.delivered_at is not null then s.delivered_at > s.expected_arrival_at
            when s.status in ('in_transit','delayed') then now() > s.expected_arrival_at end as is_late,
       exists (select 1 from public.temperature_reading t where t.shipment_id = s.id
                and (t.temperature_c < s.min_temp_c or t.temperature_c > s.max_temp_c)) as has_temperature_excursion
  from public.shipment s
  join public.warehouse w on w.id = s.origin_warehouse_id
  join public.retailer r  on r.id = s.retailer_id;

create view public.v_temperature_excursions with (security_invoker = true) as
select s.id as shipment_id, s.shipment_code, s.min_temp_c, s.max_temp_c,
       min(t.recorded_at) as first_breach_at, max(t.recorded_at) as last_breach_at,
       count(*)::int as breach_readings, max(t.temperature_c) as peak_temp_c, min(t.temperature_c) as lowest_temp_c
  from public.shipment s join public.temperature_reading t on t.shipment_id = s.id
 where s.is_refrigerated and (t.temperature_c > s.max_temp_c or t.temperature_c < s.min_temp_c)
 group by s.id;

create view public.v_dashboard_metrics with (security_invoker = true) as
select
  (select count(*) from public.farm)::int                                                    as farms,
  (select count(*) from public.supplier where status = 'active')::int                        as active_suppliers,
  (select count(*) from public.ingredient_lot)::int                                          as ingredient_lots,
  (select count(*) from public.production_batch)::int                                        as production_batches,
  (select count(*) from public.finished_lot)::int                                            as finished_lots,
  (select count(*) from public.product where is_active)::int                                 as products,
  (select coalesce(sum(quantity_on_hand), 0) from public.inventory)::int                     as units_in_inventory,
  (select count(*) from public.shipment where status in ('in_transit','delayed'))::int       as active_shipments,
  (select count(*) from public.quality_test where result = 'fail')::int                      as quality_failures,
  (select count(*) from public.recall where status in ('investigating','active'))::int       as active_recalls;

-- Low stock: products whose saleable stock is below their minimum
create view public.v_low_stock with (security_invoker = true) as
select p.id as product_id, p.sku, p.name, p.min_stock_units,
       coalesce(sum(i.quantity_on_hand) filter (where i.status = 'available' and fl.status = 'released'
                                                and fl.expiry_date >= current_date), 0)::int as saleable_units
  from public.product p
  left join public.production_batch pb on pb.product_id = p.id
  left join public.finished_lot fl     on fl.batch_id = pb.id
  left join public.inventory i         on i.finished_lot_id = fl.id
 where p.is_active
 group by p.id
having coalesce(sum(i.quantity_on_hand) filter (where i.status = 'available' and fl.status = 'released'
                                                and fl.expiry_date >= current_date), 0) < p.min_stock_units;

-- Ledger ↔ balance proof (should always return zero rows)
create view public.v_inventory_ledger_mismatch with (security_invoker = true) as
select i.id, i.quantity_on_hand, coalesce(sum(m.quantity_delta), 0) as ledger_sum
  from public.inventory i left join public.inventory_movement m on m.inventory_id = i.id
 group by i.id having i.quantity_on_hand <> coalesce(sum(m.quantity_delta), 0);

grant select on all tables in schema public to authenticated;
