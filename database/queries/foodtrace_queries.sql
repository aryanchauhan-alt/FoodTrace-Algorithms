-- =============================================================================
-- FoodTrace — SQL demonstration queries (run against the seeded database)
-- Each query states the SQL feature it demonstrates. All use the real schema.
-- Run:  psql -f database/queries/foodtrace_queries.sql
-- =============================================================================

-- Q1. Basic SELECT + WHERE + ORDER BY: organic-certified farms by area
select farm_code, name, district, area_hectares
  from farm
 where certification = 'organic'
 order by area_hectares desc;

-- Q2. Pattern matching + IS NULL: lots that were ordered but have not been received yet
select lot_code, promised_date, quantity_ordered
  from ingredient_lot
 where received_date is null and status = 'pending'
 order by promised_date;

-- Q3. Aggregate functions: overall production statistics
select count(*)                 as batches,
       sum(planned_units)       as planned_units,
       round(avg(planned_units)) as avg_batch_size,
       min(started_at)::date    as first_run,
       max(started_at)::date    as latest_run
  from production_batch;

-- Q4. GROUP BY + INNER JOIN: units produced per product
select p.sku, p.name, count(distinct pb.id) as batches, sum(fl.quantity_units) as units_produced
  from product p
  join production_batch pb on pb.product_id = p.id
  join finished_lot fl     on fl.batch_id = pb.id
 group by p.sku, p.name
 order by units_produced desc;

-- Q5. GROUP BY + HAVING: suppliers with more than one rejected ingredient lot
select s.name, count(*) filter (where il.status = 'rejected') as rejected_lots, count(*) as total_lots
  from supplier s join ingredient_lot il on il.supplier_id = s.id
 group by s.name
having count(*) filter (where il.status = 'rejected') > 1;

-- Q6. LEFT JOIN: every retailer with its delivered shipment count (including retailers with none)
select r.retailer_code, r.name, count(s.id) as delivered_shipments
  from retailer r
  left join shipment s on s.retailer_id = r.id and s.status = 'delivered'
 group by r.retailer_code, r.name
 order by delivered_shipments desc;

-- Q7. Multiple joins: full provenance of one finished lot (backward trace)
select fl.lot_code, p.name as product, fa.name as factory, i.name as ingredient,
       il.lot_code as ingredient_lot, s.name as supplier, f.name as farm, f.district
  from finished_lot fl
  join production_batch pb on pb.id = fl.batch_id
  join product p           on p.id = pb.product_id
  join factory fa          on fa.id = pb.factory_id
  join batch_input bi      on bi.batch_id = pb.id
  join ingredient_lot il   on il.id = bi.ingredient_lot_id
  join ingredient i        on i.id = il.ingredient_id
  join supplier s          on s.id = il.supplier_id
  join farm f              on f.id = il.farm_id
 where fl.lot_code = (select min(lot_code) from finished_lot)
 order by i.name;

-- Q8. Forward trace: every retailer that received product made from the contaminated turmeric lot
select distinct r.name as retailer, r.city, s.shipment_code, p.name as product, si.quantity_units
  from ingredient_lot il
  join batch_input bi      on bi.ingredient_lot_id = il.id
  join finished_lot fl     on fl.batch_id = bi.batch_id
  join production_batch pb on pb.id = fl.batch_id
  join product p           on p.id = pb.product_id
  join shipment_item si    on si.finished_lot_id = fl.id
  join shipment s          on s.id = si.shipment_id
  join retailer r          on r.id = s.retailer_id
 where il.status = 'quarantined'
 order by r.name, s.shipment_code;

-- Q9. Nested (non-correlated) subquery: products whose batches used an ingredient from SUP-006
select sku, name from product
 where id in (select pb.product_id from production_batch pb
               where pb.id in (select bi.batch_id from batch_input bi
                                where bi.ingredient_lot_id in (select il.id from ingredient_lot il
                                                                join supplier s on s.id = il.supplier_id
                                                               where s.supplier_code = 'SUP-006')));

-- Q10. Correlated subquery: each ingredient lot's remaining quantity
select il.lot_code, i.name, il.quantity_received,
       il.quantity_received - (select coalesce(sum(bi.quantity_used), 0)
                                 from batch_input bi where bi.ingredient_lot_id = il.id) as remaining
  from ingredient_lot il join ingredient i on i.id = il.ingredient_id
 where il.status = 'accepted'
 order by remaining desc
 limit 10;

-- Q11. Correlated subquery in WHERE: batches larger than the average for their own product
select pb.batch_code, p.name, pb.planned_units
  from production_batch pb join product p on p.id = pb.product_id
 where pb.planned_units > (select avg(x.planned_units) from production_batch x where x.product_id = pb.product_id)
 order by p.name, pb.planned_units desc
 limit 15;

-- Q12. EXISTS: finished lots that have at least one failed quality test
select fl.lot_code, fl.status
  from finished_lot fl
 where exists (select 1 from quality_test q where q.finished_lot_id = fl.id and q.result = 'fail');

-- Q13. NOT EXISTS: released finished lots that were never shipped anywhere
select fl.lot_code, fl.packaged_on
  from finished_lot fl
 where fl.status = 'released'
   and not exists (select 1 from shipment_item si where si.finished_lot_id = fl.id)
 order by fl.packaged_on;

-- Q14. UNION: one combined list of every lot code (ingredient + finished) touched by a failed test
select il.lot_code, 'ingredient' as kind from quality_test q join ingredient_lot il on il.id = q.ingredient_lot_id where q.result = 'fail'
union
select fl.lot_code, 'finished'   as kind from quality_test q join finished_lot fl   on fl.id = q.finished_lot_id   where q.result = 'fail'
order by kind, lot_code;

-- Q15. Querying a view: warehouse utilisation
select warehouse_code, name, units_on_hand, units_quarantined, utilisation_pct
  from v_warehouse_inventory_summary order by utilisation_pct desc;

-- Q16. Querying a view: supplier scorecard with its penalty components
select supplier_code, supplier_name, quality_penalty, rejection_penalty, delay_penalty, discrepancy_penalty, incident_penalty, score
  from v_supplier_performance order by score;

-- Q17. Window function: monthly production per product with a running total
select p.name, date_trunc('month', pb.started_at)::date as month, sum(fl.quantity_units) as units,
       sum(sum(fl.quantity_units)) over (partition by p.name order by date_trunc('month', pb.started_at)) as running_total
  from production_batch pb join product p on p.id = pb.product_id join finished_lot fl on fl.batch_id = pb.id
 group by p.name, date_trunc('month', pb.started_at)
 order by p.name, month;

-- Q18. CASE + aggregation: on-time delivery rate per carrier
select carrier,
       count(*) as delivered,
       round(100.0 * count(*) filter (where delivered_at <= expected_arrival_at) / count(*), 1) as on_time_pct
  from shipment where status = 'delivered'
 group by carrier order by on_time_pct desc;

-- Q19. Temperature excursions (weak entity) joined to the goods on board
select s.shipment_code, t.recorded_at, t.temperature_c, s.max_temp_c, p.name as product, si.quantity_units
  from temperature_reading t
  join shipment s          on s.id = t.shipment_id
  join shipment_item si    on si.shipment_id = s.id
  join finished_lot fl     on fl.id = si.finished_lot_id
  join production_batch pb on pb.id = fl.batch_id
  join product p           on p.id = pb.product_id
 where t.temperature_c > s.max_temp_c
 order by t.recorded_at;

-- Q20. Recursive CTE: day-by-day stock balance of one inventory row rebuilt from its ledger
with recursive ledger as (
  select m.id, m.moved_at, m.movement_type, m.quantity_delta,
         row_number() over (order by m.moved_at, m.id) as rn
    from inventory_movement m
   where m.inventory_id = (select inventory_id from inventory_movement group by inventory_id order by count(*) desc limit 1)),
walk as (
  select rn, moved_at, movement_type, quantity_delta, quantity_delta as balance from ledger where rn = 1
  union all
  select l.rn, l.moved_at, l.movement_type, l.quantity_delta, w.balance + l.quantity_delta
    from walk w join ledger l on l.rn = w.rn + 1)
select moved_at, movement_type, quantity_delta, balance from walk order by rn;

-- Q21. Stored functions: recall impact preview and FEFO plan
select jsonb_pretty(recall_impact('ingredient_lot', (select id from ingredient_lot where status = 'quarantined' limit 1)) -> 'totals');
select * from allocate_fefo((select id from product where sku = 'FT-SNK-001'),
                            (select id from warehouse where warehouse_code = 'WH-001'), 500);

-- Q22. Transaction with explicit ROLLBACK: dispatch is all-or-nothing
begin;
  select create_shipment((select id from warehouse where warehouse_code = 'WH-001'),
                         (select id from retailer where retailer_code = 'RET-003'),
                         'Vardhan Roadways', 'VP-12-AB 1234', now(), now() + interval '8 hours',
                         (select jsonb_agg(jsonb_build_object('finished_lot_id', finished_lot_id, 'units', allocated_units))
                            from allocate_fefo((select id from product where sku = 'FT-SNK-001'),
                                               (select id from warehouse where warehouse_code = 'WH-001'), 200))) as new_shipment;
  select sum(quantity_on_hand) as wh001_units_before from inventory
   where warehouse_id = (select id from warehouse where warehouse_code = 'WH-001');
  select dispatch_shipment((select id from shipment where status = 'planned' order by created_at desc limit 1));
  select sum(quantity_on_hand) as wh001_units_after from inventory
   where warehouse_id = (select id from warehouse where warehouse_code = 'WH-001');
rollback;   -- the shipment, its items and the stock movements all disappear together

-- Q23. Audit trail (populated by triggers for every non-seed change)
select table_name, action, count(*) from audit_log group by table_name, action order by 3 desc;
