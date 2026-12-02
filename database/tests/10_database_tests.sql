-- =============================================================================
-- FoodTrace database test suite.
-- Run against a freshly migrated + seeded database (see scripts/db-test.sh).
-- Each test is self-contained; state-changing tests run inside a savepoint-like
-- BEGIN … ROLLBACK so the suite leaves the data unchanged.
-- Output: "ok - <name>" per passing test; the first failure aborts (ON_ERROR_STOP).
-- =============================================================================
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
\o /dev/null

-- tiny assertion helpers ------------------------------------------------------
create or replace function pg_temp.ok(cond boolean, name text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL - %', name; end if;
  raise notice 'ok - %', name;
end $$;

-- expects the statement to fail with a given SQLSTATE (and optional message fragment)
create or replace function pg_temp.throws(stmt text, state text, name text, frag text default null) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if sqlstate = state and (frag is null or sqlerrm ilike '%' || frag || '%') then
      raise notice 'ok - % (% %)', name, sqlstate, left(sqlerrm, 90);
      return;
    end if;
    raise exception 'FAIL - % : expected %, got % %', name, state, sqlstate, sqlerrm;
  end;
  raise exception 'FAIL - % : statement unexpectedly succeeded', name;
end $$;

-- =============================================================================
-- 1. Schema & seed integrity
-- =============================================================================
select pg_temp.ok((select count(*) from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE') = 21,
                  'schema has 21 base tables');
select pg_temp.ok(not exists (select 1 from pg_tables where schemaname = 'public' and not rowsecurity), 'RLS enabled on every public table');
select pg_temp.ok((select count(*) from v_inventory_ledger_mismatch) = 0, 'inventory balance equals movement ledger for every row');
select pg_temp.ok(not exists (select 1 from inventory where quantity_on_hand < 0), 'no negative stock in seed');
select pg_temp.ok(not exists (
  select 1 from ingredient_lot il
   where il.quantity_received < (select coalesce(sum(quantity_used), 0) from batch_input where ingredient_lot_id = il.id)),
  'no ingredient lot is over-consumed');
select pg_temp.ok(not exists (
  select 1 from shipment_item si join shipment s on s.id = si.shipment_id join finished_lot fl on fl.id = si.finished_lot_id
   where s.dispatched_at::date > fl.expiry_date), 'no lot was dispatched after its expiry date');
select pg_temp.ok(not exists (
  select 1 from batch_input bi join ingredient_lot il on il.id = bi.ingredient_lot_id
   join production_batch pb on pb.id = bi.batch_id where il.factory_id <> pb.factory_id),
  'every consumed ingredient lot was received at the consuming factory');
select pg_temp.ok((select count(*) from production_batch pb where not exists (select 1 from batch_input where batch_id = pb.id)) = 0,
  'every production batch has at least one input (total participation)');
select pg_temp.ok((select count(*) from recall where status in ('investigating','active')) >= 1, 'seed contains an open investigation');
select pg_temp.ok(exists (select 1 from v_temperature_excursions), 'seed contains a cold-chain excursion');
select pg_temp.ok(exists (select 1 from ingredient_lot where status = 'quarantined'), 'contaminated ingredient lot was auto-quarantined by failed test');

-- =============================================================================
-- 2. Declarative constraints
-- =============================================================================
select pg_temp.throws($$insert into farm (farm_code,name,owner_name,village,district,state,latitude,longitude,area_hectares)
                       values ('FRM-900','X Farm','A','B','C','D',95,10,1)$$, '23514', 'CHECK: latitude range');
select pg_temp.throws($$insert into farm (farm_code,name,owner_name,village,district,state,latitude,longitude,area_hectares)
                       values ('BAD','Xy','A','B','C','D',10,10,1)$$, '23514', 'CHECK: farm code format');
select pg_temp.throws($$insert into supplier (supplier_code,name,gstin,contact_person,email,phone,city)
                       select 'SUP-901','Dup GSTIN Co', gstin,'a','a@b.co','1','c' from supplier limit 1$$, '23505', 'UNIQUE: supplier GSTIN');
select pg_temp.throws($$insert into ingredient_lot (lot_code,ingredient_id,supplier_id,farm_id,factory_id,harvest_date,promised_date,
                         quantity_ordered,unit_cost,expiry_date) values ('IL-2026-9001',gen_random_uuid(),gen_random_uuid(),
                         gen_random_uuid(),gen_random_uuid(),current_date,current_date,10,1,current_date+5)$$, '23503', 'FK: ingredient lot needs real parents');
select pg_temp.throws($$insert into quality_test (test_code, ingredient_lot_id, finished_lot_id, test_type, parameter, lab_name, inspector_name)
                       select 'QT-2026-9001', (select id from ingredient_lot limit 1), (select id from finished_lot limit 1),
                              'physical','x','lab','me'$$, '23514', 'CHECK: quality test targets exactly one subject');
select pg_temp.throws($$insert into shipment (shipment_code, origin_warehouse_id, retailer_id, carrier, vehicle_no, is_refrigerated,
                         planned_dispatch_at, expected_arrival_at) select 'SH-2026-9001', w.id, r.id, 'c', 'v', true, now(), now() + interval '1 day'
                         from warehouse w, retailer r limit 1$$, '23514', 'CHECK: refrigerated shipment requires a temperature range');
select pg_temp.throws($$update recall set status = 'completed' where status = 'investigating'$$, '23514', 'CHECK: recall status needs matching timestamps');
select pg_temp.throws($$delete from farm where farm_code = 'FRM-003'$$, '23503', 'FK RESTRICT: cannot delete a farm with traceable lots');
select pg_temp.throws($$update inventory set quantity_on_hand = quantity_on_hand + 5 where id = (select id from inventory limit 1)$$,
                      '23514', 'TRIGGER: direct balance edits are blocked (ledger only)');
select pg_temp.throws($$update inventory_movement set quantity_delta = 1 where id = (select min(id) from inventory_movement)$$,
                      '42501', 'TRIGGER: ledger rows are append-only');

-- =============================================================================
-- 3. Ingredient consumption guard & batch transaction
-- =============================================================================
begin;
select pg_temp.throws($$select create_production_batch(
    (select id from product where sku = 'FT-SNK-001'), (select id from factory where factory_code = 'FAC-001'), 100, 'Test',
    jsonb_build_array(jsonb_build_object('ingredient_lot_id', (select id from ingredient_lot where status = 'quarantined' limit 1), 'quantity', 1)))$$,
  '23514', 'quarantined ingredient lot cannot be consumed', 'quarantined');
rollback;

begin;
select pg_temp.throws($$select create_production_batch(
    (select id from product where sku = 'FT-RDY-002'), (select id from factory where factory_code = 'FAC-003'), 100, 'Test',
    jsonb_build_array(jsonb_build_object('ingredient_lot_id',
      (select il.id from ingredient_lot il join factory f on f.id = il.factory_id where f.factory_code = 'FAC-001' and il.status = 'accepted' limit 1),
      'quantity', 1)))$$,
  '23514', 'ingredient lot from another factory is rejected', 'different factory');
rollback;

-- atomicity: a valid first input followed by an over-consumption must roll back BOTH
begin;
create temp table t_before as select count(*) n from production_batch;
create temp table t_lots as
  select il.id, public.ingredient_lot_remaining(il.id) rem
    from ingredient_lot il join factory f on f.id = il.factory_id join ingredient i on i.id = il.ingredient_id
   where f.factory_code = 'FAC-001' and il.status = 'accepted' and il.expiry_date > current_date
     and public.ingredient_lot_remaining(il.id) > 1
   order by il.id limit 2;
select pg_temp.throws(format($$select create_production_batch(
    (select id from product where sku = 'FT-SNK-001'), (select id from factory where factory_code = 'FAC-001'), 100, 'Test',
    jsonb_build_array(jsonb_build_object('ingredient_lot_id', %L, 'quantity', 1),
                      jsonb_build_object('ingredient_lot_id', %L, 'quantity', %s)))$$,
    (select id from t_lots order by id limit 1), (select id from t_lots order by id desc limit 1),
    (select rem + 1000 from t_lots order by id desc limit 1)),
  '23514', 'over-consumption is rejected', 'remaining');
select pg_temp.ok((select count(*) from production_batch) = (select n from t_before), 'ROLLBACK: failed batch left no batch row behind');
select pg_temp.ok(public.ingredient_lot_remaining((select id from t_lots order by id limit 1)) = (select rem from t_lots order by id limit 1),
                  'ROLLBACK: first input of failed batch was not consumed');

-- success path: batch + inputs + finished lot + receipt in one go
select pg_temp.ok(create_production_batch(
    (select id from product where sku = 'FT-SNK-001'), (select id from factory where factory_code = 'FAC-001'), 100, 'Test',
    jsonb_build_array(jsonb_build_object('ingredient_lot_id', (select id from t_lots order by id limit 1), 'quantity', 1))) is not null,
  'create_production_batch commits a valid batch');
select pg_temp.ok(register_finished_lot((select id from production_batch where supervisor_name = 'Test'), 95,
                                        (select id from warehouse where warehouse_code = 'WH-001')) is not null,
                  'register_finished_lot creates lot + inventory receipt');
select pg_temp.ok((select i.quantity_on_hand from inventory i join finished_lot fl on fl.id = i.finished_lot_id
                    join production_batch pb on pb.id = fl.batch_id where pb.supervisor_name = 'Test') = 95,
                  'receipt movement updated the balance through the ledger');
select pg_temp.ok((select status from production_batch where supervisor_name = 'Test') = 'completed', 'batch auto-completed on first packed lot');
select pg_temp.ok((batch_reconciliation((select id from production_batch where supervisor_name = 'Test')) ->> 'produced_units')::int = 95,
                  'batch_reconciliation reports produced units');
rollback;

-- =============================================================================
-- 4. Inventory: FEFO, dispatch guards, transfers, adjustments
-- =============================================================================
begin;
create temp table t_fefo as
  select * from allocate_fefo((select id from product where sku = 'FT-SNK-001'), (select id from warehouse where warehouse_code = 'WH-001'), 300);
select pg_temp.ok((select sum(allocated_units) from t_fefo) = 300, 'FEFO allocates exactly the requested units');
select pg_temp.ok(not exists (
  select 1 from t_fefo a, inventory i join finished_lot fl on fl.id = i.finished_lot_id join production_batch pb on pb.id = fl.batch_id
   where i.warehouse_id = (select id from warehouse where warehouse_code = 'WH-001') and pb.product_id = (select id from product where sku = 'FT-SNK-001')
     and i.status = 'available' and fl.status = 'released' and i.quantity_on_hand > 0 and fl.expiry_date >= current_date
     and fl.expiry_date < (select max(expiry_date) from t_fefo) and fl.id not in (select finished_lot_id from t_fefo)),
  'FEFO never skips an earlier-expiring saleable lot');
select pg_temp.throws($$select * from allocate_fefo((select id from product where sku = 'FT-SNK-001'),
                        (select id from warehouse where warehouse_code = 'WH-001'), 10000000)$$, '23514', 'FEFO refuses impossible allocation');

-- dispatch success + negative-stock prevention
create temp table t_ship as select create_shipment(
  (select id from warehouse where warehouse_code = 'WH-001'), (select id from retailer where retailer_code = 'RET-001'),
  'Test Carrier', 'VP-00-TT 0001', now(), now() + interval '10 hours',
  (select jsonb_agg(jsonb_build_object('finished_lot_id', finished_lot_id, 'units', allocated_units)) from t_fefo)) id;
create temp table t_before_qty as select i.id, i.quantity_on_hand from inventory i join t_fefo f on f.finished_lot_id = i.finished_lot_id
  where i.warehouse_id = (select id from warehouse where warehouse_code = 'WH-001');
select dispatch_shipment((select id from t_ship));
select pg_temp.ok((select sum(b.quantity_on_hand - i.quantity_on_hand) from t_before_qty b join inventory i on i.id = b.id) = 300,
                  'dispatch decremented stock by exactly the shipped units');
select pg_temp.ok((select status from shipment where id = (select id from t_ship)) = 'in_transit', 'dispatch moved shipment to in_transit');
select pg_temp.throws($$select dispatch_shipment((select id from t_ship))$$, '23514', 'a shipment cannot be dispatched twice');
select pg_temp.throws($$insert into shipment_item select (select id from t_ship), id, 1 from finished_lot limit 1$$, '23514',
                      'items of a dispatched shipment are frozen');
select pg_temp.throws($$insert into inventory_movement (inventory_id, movement_type, quantity_delta, reason)
                        select id, 'adjustment', -(quantity_on_hand + 1), 'test' from inventory where quantity_on_hand > 0 limit 1$$,
                      '23514', 'negative stock is impossible', 'insufficient stock');
select update_shipment_status((select id from t_ship), 'delivered');
select pg_temp.ok((select delivered_at is not null from shipment where id = (select id from t_ship)), 'delivery recorded');
rollback;

begin;
-- quarantined / on-hold stock cannot be dispatched
select pg_temp.throws($$insert into inventory_movement (inventory_id, movement_type, quantity_delta, shipment_id, reason)
                        select i.id, 'dispatch', -1, (select id from shipment limit 1), 'test'
                          from inventory i where i.status = 'hold' and i.quantity_on_hand > 0 limit 1$$,
                      '23514', 'held stock cannot be dispatched', 'inventory is hold');
rollback;

begin;
select transfer_inventory(i.finished_lot_id, i.warehouse_id, (select id from warehouse where warehouse_code = 'WH-005'), 10)
  from inventory i join finished_lot fl on fl.id = i.finished_lot_id
 where i.warehouse_id = (select id from warehouse where warehouse_code = 'WH-001') and i.status = 'available'
   and fl.status = 'released' and fl.expiry_date > current_date and i.quantity_on_hand >= 10 limit 1;
select pg_temp.ok((select count(*) from v_inventory_ledger_mismatch) = 0, 'transfer keeps ledger and balances consistent');
select pg_temp.ok((select sum(quantity_delta) from inventory_movement where movement_type in ('transfer_in','transfer_out')
                   and moved_at > now() - interval '1 minute') = 0, 'transfer is stock-neutral');
select adjust_inventory((select id from inventory where quantity_on_hand > 20 limit 1), 7, 'Forklift damage', 'damage');
select pg_temp.ok((select quantity_delta from inventory_movement order by id desc limit 1) = -7, 'damage write-off is always negative');
rollback;

-- =============================================================================
-- 5. Quality → hold, recall workflow (scenario 2) and rollback
-- =============================================================================
begin;
create temp table t_fl as select id from finished_lot where status = 'released'
  and exists (select 1 from inventory i where i.finished_lot_id = finished_lot.id and i.status = 'available' and i.quantity_on_hand > 0) limit 1;
insert into quality_test (test_code, finished_lot_id, test_type, parameter, measured_value, unit, upper_limit, lab_name, inspector_name)
values ('QT-2026-9900', (select id from t_fl), 'microbial', 'Salmonella', 3, 'cfu/25g', 0, 'Lab', 'Inspector');
select pg_temp.ok((select result from quality_test where test_code = 'QT-2026-9900') = 'fail', 'test result derived from limits');
select pg_temp.ok((select status from finished_lot where id = (select id from t_fl)) = 'on_hold', 'failed test puts the finished lot on hold');
select pg_temp.ok(not exists (select 1 from inventory where finished_lot_id = (select id from t_fl) and status = 'available'),
                  'failed test holds the lot''s inventory');
rollback;

begin;
create temp table t_src as select id from ingredient_lot where status = 'quarantined' limit 1;
create temp table t_imp as select recall_impact('ingredient_lot', (select id from t_src)) j;
select pg_temp.ok(((select j from t_imp) -> 'totals' ->> 'finished_lots')::int > 0, 'impact finds downstream finished lots');
select pg_temp.ok(((select j from t_imp) -> 'totals' ->> 'retailers')::int > 0, 'impact reaches retailers through shipments');
select pg_temp.ok(
  ((select j from t_imp) -> 'totals' ->> 'finished_lots')::int =
  (select count(*) from finished_lot fl where fl.batch_id in
     (select batch_id from batch_input where ingredient_lot_id = (select id from t_src))),
  'impact lot count equals an independent join');
select pg_temp.ok((trace_forward((select id from t_src)) -> 'finished_lots') = (
    select jsonb_agg(x order by x->>'packaged_on') from jsonb_array_elements(trace_forward((select id from t_src)) -> 'finished_lots') x),
  'forward trace returns finished lots');
create temp table t_rc as select open_recall_investigation('Lead in turmeric', 'chemical', 'critical', 'test',
                                    'ingredient_lot', (select id from t_src), null, true) id;
select pg_temp.ok((select status from recall where id = (select id from t_rc)) = 'investigating', 'investigation opened');
select pg_temp.ok(confirm_recall((select id from t_rc)) = ((select j from t_imp) -> 'totals' ->> 'finished_lots')::int,
                  'confirm_recall snapshots every affected lot');
select pg_temp.ok(not exists (select 1 from recall_lot rl join finished_lot fl on fl.id = rl.finished_lot_id
                               where rl.recall_id = (select id from t_rc) and fl.status <> 'recalled'), 'affected lots marked recalled');
select pg_temp.ok(not exists (select 1 from recall_lot rl join inventory i on i.finished_lot_id = rl.finished_lot_id
                               where rl.recall_id = (select id from t_rc) and i.status <> 'quarantined'), 'affected stock quarantined');
select pg_temp.ok((select units_recovered from v_active_recalls where id = (select id from t_rc))
                  = ((select j from t_imp) -> 'totals' ->> 'units_in_warehouses')::int, 'warehouse stock counts as recovered');
select pg_temp.throws($$select confirm_recall((select id from t_rc))$$, '23514', 'a recall cannot be confirmed twice');
select pg_temp.throws($$insert into inventory_movement (inventory_id, movement_type, quantity_delta, shipment_id, reason)
                        select i.id, 'dispatch', -1, (select id from shipment limit 1), 'x' from inventory i
                         join recall_lot rl on rl.finished_lot_id = i.finished_lot_id
                         where rl.recall_id = (select id from t_rc) and i.quantity_on_hand > 0 limit 1$$,
                      '23514', 'recalled stock cannot be dispatched');
select record_recall_recovery((select id from t_rc), (select finished_lot_id from recall_lot where recall_id = (select id from t_rc)
                               and units_recovered < units_at_recall limit 1), 1);
select pg_temp.throws($$select record_recall_recovery((select id from t_rc), (select finished_lot_id from recall_lot
                        where recall_id = (select id from t_rc) limit 1), 1000000)$$, '23514', 'recovery cannot exceed affected units');
select close_recall((select id from t_rc), 'completed');
select pg_temp.ok((select status from recall where id = (select id from t_rc)) = 'completed', 'recall closed');
rollback;
select pg_temp.ok(not exists (select 1 from recall where is_simulation), 'ROLLBACK: simulated recall fully reverted');

-- scenario 3: cold-chain recall scopes only the shipped units, warehouse stock untouched
begin;
create temp table t_cc as select id, source_shipment_id from recall where source_shipment_id is not null and status = 'investigating';
create temp table t_cc_inv as select i.id, i.status from inventory i where i.finished_lot_id in
  (select finished_lot_id from shipment_item where shipment_id = (select source_shipment_id from t_cc));
select confirm_recall((select id from t_cc));
select pg_temp.ok((select sum(units_at_recall) from recall_lot where recall_id = (select id from t_cc))
                  = (select sum(quantity_units) from shipment_item where shipment_id = (select source_shipment_id from t_cc)),
                  'cold-chain recall covers exactly the units on the shipment');
select pg_temp.ok(not exists (select 1 from t_cc_inv b join inventory i on i.id = b.id where i.status <> b.status),
                  'cold-chain recall leaves warehouse stock status unchanged');
rollback;

-- =============================================================================
-- 6. Public verification exposes no confidential data
-- =============================================================================
select pg_temp.ok((select verify_product(qr_token) ->> 'product_name' from finished_lot limit 1) is not null, 'verify_product resolves a QR token');
select pg_temp.ok(verify_product(gen_random_uuid()) is null, 'unknown QR token returns nothing');
select pg_temp.ok(not exists (
  select 1 from finished_lot fl, jsonb_object_keys(verify_product(fl.qr_token)) k
   where k in ('supplier','supplier_name','unit_cost','quantity_on_hand','warehouse','retailer','quantity_units')),
  'verification payload has no supplier, cost, stock or customer fields');
select pg_temp.ok((select verify_product(fl.qr_token) ->> 'status' from finished_lot fl where fl.status = 'recalled' limit 1) = 'recalled',
                  'recalled lot reports recalled status publicly');

-- =============================================================================
-- 7. Row Level Security (switching to the Supabase "authenticated" role)
-- =============================================================================
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1','admin@test.local'), ('00000000-0000-0000-0000-0000000000a2','supplier@test.local'),
  ('00000000-0000-0000-0000-0000000000a3','retailer@test.local'), ('00000000-0000-0000-0000-0000000000a4','wh@test.local'),
  ('00000000-0000-0000-0000-0000000000a5','qi@test.local'), ('00000000-0000-0000-0000-0000000000a6','nobody@test.local');
update profile set role = 'super_admin' where id = '00000000-0000-0000-0000-0000000000a1';
update profile set role = 'supplier', supplier_id = (select id from supplier where supplier_code = 'SUP-006') where id = '00000000-0000-0000-0000-0000000000a2';
update profile set role = 'retailer', retailer_id = (select id from retailer where retailer_code = 'RET-001') where id = '00000000-0000-0000-0000-0000000000a3';
update profile set role = 'warehouse_manager', warehouse_id = (select id from warehouse where warehouse_code = 'WH-003') where id = '00000000-0000-0000-0000-0000000000a4';
update profile set role = 'quality_inspector' where id = '00000000-0000-0000-0000-0000000000a5';
select pg_temp.ok((select count(*) from profile where id::text like '00000000-0000-0000-0000-0000000000a%') = 6, 'sign-up trigger created profiles');
select pg_temp.ok((select role from profile where id = '00000000-0000-0000-0000-0000000000a6') = 'retailer', 'new users get least-privilege role');
create temp table t_counts as select
  (select count(*) from ingredient_lot where supplier_id = (select id from supplier where supplier_code = 'SUP-006')) sup_lots,
  (select count(*) from shipment where retailer_id = (select id from retailer where retailer_code = 'RET-001')) ret_ships,
  (select count(*) from inventory where warehouse_id = (select id from warehouse where warehouse_code = 'WH-003')) wh_inv,
  (select count(*) from ingredient_lot) all_lots, (select count(*) from shipment) all_ships;
grant select on t_counts to authenticated;

set local role authenticated;
-- anonymous JWT-less authenticated session sees nothing operational
select set_config('request.jwt.claim.sub', '', true);
select pg_temp.ok((select count(*) from ingredient_lot) = 0, 'RLS: no profile → no ingredient lots');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);  -- supplier SUP-006
select pg_temp.ok((select count(*) from ingredient_lot) = (select sup_lots from t_counts), 'RLS: supplier sees only its own ingredient lots');
select pg_temp.ok((select count(*) from inventory) = 0, 'RLS: supplier cannot see inventory');
select pg_temp.ok((select count(*) from audit_log) = 0, 'RLS: supplier cannot read audit log');
select pg_temp.throws($$insert into farm (farm_code,name,owner_name,village,district,state,latitude,longitude,area_hectares)
                       values ('FRM-950','Rogue Farm','A','B','C','D',10,10,1)$$, '42501', 'RLS: supplier cannot create master data');
select pg_temp.throws($$update profile set role = 'super_admin' where id = auth.uid()$$, '42501', 'supplier cannot self-promote');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', true);  -- retailer RET-001
select pg_temp.ok((select count(*) from shipment) = (select ret_ships from t_counts), 'RLS: retailer sees only its shipments');
select pg_temp.ok((select count(*) from finished_lot) = (select count(distinct si.finished_lot_id) from shipment_item si),
                  'RLS: retailer sees only lots shipped to it');
select pg_temp.ok((select count(*) from ingredient_lot) = 0, 'RLS: retailer cannot see ingredient sourcing');
select pg_temp.throws($$select open_recall_investigation('x','chemical','low','x','ingredient_lot',gen_random_uuid())$$, '42501',
                      'RLS: retailer cannot open recalls');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a4', true);  -- WH-003 manager
select pg_temp.ok((select count(*) from inventory) = (select wh_inv from t_counts), 'RLS: warehouse manager sees only own warehouse stock');
select pg_temp.ok((select count(*) from shipment where origin_warehouse_id <> (select id from warehouse where warehouse_code = 'WH-003')) = 0,
                  'RLS: warehouse manager sees only own outbound shipments');
select pg_temp.throws($$select confirm_recall((select id from recall where status = 'investigating' limit 1))$$, 'P0002',
                      'RLS: warehouse manager cannot lock/confirm a recall');
with u as (update inventory set status = 'quarantined' where warehouse_id <> app.my_warehouse_id() returning 1)
select pg_temp.ok((select count(*) from u) = 0, 'RLS: warehouse manager cannot modify another warehouse''s stock');
select pg_temp.throws($$select reset_demo_data()$$, '42501', 'only a super admin can reset demo data');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a5', true);  -- quality inspector
create temp table t_qi as select open_recall_investigation('QI drill', 'chemical', 'high', 'RLS path test', 'ingredient_lot',
  (select id from ingredient_lot where status = 'quarantined' limit 1), null, true) id;
select pg_temp.ok(confirm_recall((select id from t_qi)) > 0, 'RLS: quality inspector can run the full recall workflow');
select pg_temp.ok((select count(*) from audit_log) = 0, 'RLS: inspector cannot read the audit log');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);  -- super admin
select pg_temp.ok((select count(*) from ingredient_lot) = (select all_lots from t_counts), 'RLS: admin sees every ingredient lot');
select pg_temp.ok((select count(*) from audit_log where table_name = 'recall' and actor_id = '00000000-0000-0000-0000-0000000000a5') >= 1,
                  'audit trail recorded the inspector as the actor of the recall');
reset role;
rollback;
