-- =============================================================================
-- FoodTrace — 0710 corrections found during Phase 4 verification
--  1. recent_activity(): print measured values without trailing zeros (18.4000 → 18.4)
--  2. app.seed_demo_data(): realistic on-time delivery rate (was ~37% because simulated arrival was
--     computed from planned time but added to the later actual dispatch). Takes effect on the next
--     (explicit) reseed only; existing data is not touched by this migration.
-- =============================================================================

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
           q.parameter || coalesce(' · ' || trim_scale(q.measured_value) || ' ' || q.unit, ''), 'quality_test', q.id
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

create or replace function app.seed_demo_data() returns jsonb
language plpgsql security definer set search_path = public, app, pg_temp as $$
declare
  d0        date := current_date;
  now_ts    timestamptz := now();
  n_il int := 0; n_pb int := 0; n_fl int := 0; n_qt int := 0; n_sh int := 0;
  k int; w_start date; v_date date;
  r record; rr record; lot record; x record;
  v_id uuid; v_id2 uuid; v_inv uuid; v_lot uuid;
  v_need numeric; v_take numeric; v_left numeric;
  v_sup text; v_farm text; v_flaky boolean; v_fail boolean;
  v_ordered numeric; v_received numeric; v_recv_date date; v_prom date;
  v_units int; v_split int; v_wh text; v_status batch_status;
  v_ship uuid; v_disp timestamptz; v_exp timestamptz; v_arr timestamptz; v_sstatus shipment_status;
  v_total int; v_want int; v_t timestamptz;
  v_retailer uuid; v_cold boolean;
  v_recall uuid; v_excursion uuid; v_contam uuid; v_test uuid;
  v_step int; v_off int; v_code text;
begin
  perform set_config('app.seeding', 'on', true);
  perform setseed(0.2026);

  -- keep demo-user ↔ organisation links across a reset
  drop table if exists _links;
  create temp table _links on commit drop as
    select p.id, s.supplier_code, f.factory_code, w.warehouse_code, rt.retailer_code
      from profile p
      left join supplier s on s.id = p.supplier_id   left join factory f on f.id = p.factory_id
      left join warehouse w on w.id = p.warehouse_id left join retailer rt on rt.id = p.retailer_id;

  truncate audit_log, recall_lot, recall, temperature_reading, inventory_movement, shipment_item,
           shipment, inventory, quality_test, finished_lot, batch_input, production_batch, ingredient_lot;
  delete from retailer; delete from warehouse; delete from product; delete from factory;
  delete from ingredient; delete from supplier; delete from farm;

  -- ------------------------------------------------------------------ master data
  insert into farm (farm_code, name, owner_name, village, district, state, latitude, longitude, area_hectares, certification) values
   ('FRM-001','Sona Dhaan Farm','Harish Patwardhan','Kesarwadi Khurd','Amrapur','Vardhan Pradesh',18.621400,73.912300,42.50,'organic'),
   ('FRM-002','Neel Ragi Fields','Sunita Gaikwad','Ragiwadi','Neelkanth','Vardhan Pradesh',18.752100,74.118800,28.00,'organic'),
   ('FRM-003','Haldi Bagh Estate','Mahesh Koli','Pitambari','Suryanagar','Vardhan Pradesh',18.412600,74.331900,35.20,'gap'),
   ('FRM-004','Lalmirch Fields','Rekha Jadhav','Tikhatpur','Devgiri','Vardhan Pradesh',18.291800,74.052700,22.40,'conventional'),
   ('FRM-005','Gaushala Dairy Farm','Vinod Patil','Doodhgaon','Kesarwadi','Vardhan Pradesh',18.553300,73.781100,60.00,'gap'),
   ('FRM-006','Tur Valley Smallholders','Anita Shinde','Dalwadi','Neelkanth','Vardhan Pradesh',18.831200,74.209400,51.30,'conventional'),
   ('FRM-007','Jeera Hills Spice Garden','Farooq Shaikh','Masalapur','Devgiri','Vardhan Pradesh',18.214500,73.968200,18.60,'organic'),
   ('FRM-008','Aamrai Orchards','Prakash Desai','Ambewadi','Suryanagar','Vardhan Pradesh',18.361700,74.482500,46.00,'gap'),
   ('FRM-009','Lalbagh Tomato Growers','Kavita More','Tamatwadi','Amrapur','Vardhan Pradesh',18.684900,73.857600,15.80,'conventional'),
   ('FRM-010','Mungphali Farms','Ganesh Pawar','Shengdal','Neelkanth','Vardhan Pradesh',18.902300,74.021600,38.70,'conventional'),
   ('FRM-011','Ganna Kheti Cooperative','Sanjay Kulkarni','Gudwadi','Kesarwadi','Vardhan Pradesh',18.492800,73.694400,74.20,'organic');

  insert into supplier (supplier_code, name, gstin, contact_person, email, phone, city, onboarded_on) values
   ('SUP-001','Kesar Spice Traders','99AAKCK4821F1Z3','Imran Qureshi','orders@kesarspice.example','+91 90110 22031','Devgiri', d0 - 900),
   ('SUP-002','Amrapur Grain Collective','99AAFCA7314G1Z8','Shalini Deshmukh','supply@amrapurgrain.example','+91 90110 22047','Amrapur', d0 - 1200),
   ('SUP-003','Kesarwadi Dairy Cooperative','99AAACK9052D1Z1','Vikas Joshi','milk@kesarwadidairy.example','+91 90110 22088','Kesarwadi', d0 - 1500),
   ('SUP-004','Devgiri Orchards & Produce','99AAGFD6620P1Z4','Neha Bhosale','sales@devgiriorchards.example','+91 90110 22102','Suryanagar', d0 - 700),
   ('SUP-005','Suryanagar Oil & Jaggery Mills','99AAHCS3381M1Z6','Rajesh Thakur','dispatch@suryamills.example','+91 90110 22119','Neelkanth', d0 - 1000),
   ('SUP-006','Greenline Agro Aggregators','99AAJCG1907A1Z2','Tushar Wagh','trade@greenlineagro.example','+91 90110 22164','Amrapur', d0 - 260);

  insert into ingredient (ingredient_code, name, category, unit, is_allergen, allergen_note, storage_condition) values
   ('ING-001','Basmati Rice','grain','kg',false,null,'ambient'),
   ('ING-002','Whole Wheat','grain','kg',true,'Gluten (wheat)','ambient'),
   ('ING-003','Finger Millet (Ragi)','grain','kg',false,null,'ambient'),
   ('ING-004','Toor Dal','pulse','kg',false,null,'ambient'),
   ('ING-005','Turmeric Powder','spice','kg',false,null,'ambient'),
   ('ING-006','Red Chilli Powder','spice','kg',false,null,'ambient'),
   ('ING-007','Cumin Seed','spice','kg',false,null,'ambient'),
   ('ING-008','Black Pepper','spice','kg',false,null,'ambient'),
   ('ING-009','Whole Milk','dairy','l',true,'Milk','chilled'),
   ('ING-010','Cold-Pressed Groundnut Oil','oil','l',true,'Peanut (groundnut)','ambient'),
   ('ING-011','Tomato','produce','kg',false,null,'chilled'),
   ('ING-012','Alphonso Mango Pulp','produce','kg',false,null,'chilled'),
   ('ING-013','Organic Jaggery','sweetener','kg',false,null,'ambient'),
   ('ING-014','Green Cardamom','spice','kg',false,null,'ambient');

  insert into factory (factory_code, name, city, fssai_license, daily_capacity_units) values
   ('FAC-001','Amrapur Foods Works','Amrapur','10019022000123',12000),
   ('FAC-002','Kesarwadi Dairy Kitchen','Kesarwadi','10019022000456',8000),
   ('FAC-003','Suryanagar Ready Foods','Suryanagar','10019022000789',9000);

  insert into product (sku, name, category, net_quantity, net_unit, shelf_life_days, storage_condition, min_stock_units, description) values
   ('FT-SNK-001','Masala Millet Crisps','snacks',60,'g',180,'ambient',2500,'Baked finger-millet crisps seasoned with Devgiri chilli and Suryanagar turmeric.'),
   ('FT-BEV-001','Golden Turmeric Latte Mix','beverages',200,'g',365,'ambient',800,'Stone-ground turmeric, jaggery, black pepper and cardamom. Just add hot milk.'),
   ('FT-STP-001','Basmati Pulao Kit','staples',500,'g',270,'ambient',1500,'Aged single-farm basmati with whole cumin, pepper and cardamom.'),
   ('FT-BKR-001','Multigrain Atta Bread','bakery',400,'g',6,'ambient',300,'Whole wheat and ragi loaf, sweetened with jaggery.'),
   ('FT-BEV-002','Alphonso Mango Lassi','beverages',200,'ml',21,'chilled',800,'Cultured whole milk blended with Alphonso pulp. Keep refrigerated at 2–8 °C.'),
   ('FT-RDY-001','Paneer Tikka Masala','ready_meals',300,'g',6,'chilled',250,'Fresh-set paneer in a tomato and spice gravy. Keep refrigerated.'),
   ('FT-RDY-002','Dal Tadka Ready Meal','ready_meals',300,'g',270,'ambient',1000,'Slow-cooked toor dal tempered with cumin. Shelf-stable retort pouch.'),
   ('FT-CND-001','Tomato Jaggery Chutney','condiments',250,'g',365,'ambient',700,'Sweet-and-hot chutney of sun-ripened tomatoes and jaggery.');

  insert into warehouse (warehouse_code, name, city, storage_type, capacity_units, min_temp_c, max_temp_c) values
   ('WH-001','Amrapur Central DC','Amrapur','ambient',60000,15,30),
   ('WH-002','Kesarwadi Cold Hub','Kesarwadi','chilled',25000,2,8),
   ('WH-003','Suryanagar Regional DC','Suryanagar','ambient',45000,15,30),
   ('WH-004','Devgiri Cold Store','Devgiri','chilled',15000,2,8),
   ('WH-005','Neelkanth Transit Depot','Neelkanth','ambient',30000,15,32);

  insert into retailer (retailer_code, name, retailer_type, city, address, contact_email, phone) values
   ('RET-001','FreshKart Supermarket','supermarket','Amrapur','14 Station Road, Amrapur','store@freshkart.example','+91 90220 10001'),
   ('RET-002','Annapurna Kirana Stores','kirana','Kesarwadi','Shop 3, Market Lane, Kesarwadi','annapurna@kirana.example','+91 90220 10002'),
   ('RET-003','Vardhan Mart','supermarket','Suryanagar','Plot 22, MIDC Circle, Suryanagar','ops@vardhanmart.example','+91 90220 10003'),
   ('RET-004','GreenBasket Online','ecommerce','Amrapur','Fulfilment Bay 7, Amrapur Logistics Park','inbound@greenbasket.example','+91 90220 10004'),
   ('RET-005','Devgiri Daily Needs','kirana','Devgiri','Near Bus Stand, Devgiri','dailyneeds@devgiri.example','+91 90220 10005'),
   ('RET-006','Hotel Sahyadri Residency','horeca','Neelkanth','Lake View Road, Neelkanth','purchase@sahyadrires.example','+91 90220 10006'),
   ('RET-007','NatureFirst Organics','supermarket','Amrapur','2 Garden Plaza, Amrapur','buyers@naturefirst.example','+91 90220 10007'),
   ('RET-008','Neelkanth Bazaar','kirana','Neelkanth','Main Chowk, Neelkanth','bazaar@neelkanth.example','+91 90220 10008'),
   ('RET-009','QuickCart Express','ecommerce','Suryanagar','Dark Store 4, Suryanagar','supply@quickcart.example','+91 90220 10009'),
   ('RET-010','Spice Route Restaurant Group','horeca','Devgiri','Fort Road, Devgiri','kitchen@spiceroute.example','+91 90220 10010');

  -- ------------------------------------------------------------------ configuration
  drop table if exists _cfg_product, _cfg_recipe, _cfg_source, _plan;
  create temp table _cfg_product (sku text primary key, factory_code text, warehouses text[], base_units int, ord int) on commit drop;
  insert into _cfg_product values
   ('FT-SNK-001','FAC-001',array['WH-001','WH-005'],4000,1), ('FT-BEV-001','FAC-001',array['WH-001'],1500,2),
   ('FT-STP-001','FAC-001',array['WH-005'],2500,3),           ('FT-BKR-001','FAC-001',array['WH-001'],900,4),
   ('FT-BEV-002','FAC-002',array['WH-002','WH-004'],3000,5),  ('FT-RDY-001','FAC-002',array['WH-002'],700,6),
   ('FT-RDY-002','FAC-003',array['WH-003'],2200,7),           ('FT-CND-001','FAC-003',array['WH-003'],1800,8);

  create temp table _cfg_recipe (sku text, ingredient_code text, per_unit numeric) on commit drop;
  insert into _cfg_recipe values
   ('FT-SNK-001','ING-003',0.040),('FT-SNK-001','ING-010',0.012),('FT-SNK-001','ING-006',0.002),('FT-SNK-001','ING-005',0.0015),
   ('FT-BEV-001','ING-005',0.030),('FT-BEV-001','ING-013',0.150),('FT-BEV-001','ING-008',0.002),('FT-BEV-001','ING-014',0.003),
   ('FT-STP-001','ING-001',0.450),('FT-STP-001','ING-007',0.005),('FT-STP-001','ING-008',0.002),('FT-STP-001','ING-014',0.001),
   ('FT-BKR-001','ING-002',0.220),('FT-BKR-001','ING-003',0.040),('FT-BKR-001','ING-013',0.010),('FT-BKR-001','ING-010',0.008),
   ('FT-BEV-002','ING-009',0.150),('FT-BEV-002','ING-012',0.045),('FT-BEV-002','ING-013',0.012),('FT-BEV-002','ING-014',0.0005),
   ('FT-RDY-001','ING-009',0.900),('FT-RDY-001','ING-011',0.080),('FT-RDY-001','ING-006',0.003),('FT-RDY-001','ING-005',0.002),
   ('FT-RDY-001','ING-010',0.015),('FT-RDY-001','ING-007',0.002),
   ('FT-RDY-002','ING-004',0.080),('FT-RDY-002','ING-011',0.050),('FT-RDY-002','ING-005',0.002),('FT-RDY-002','ING-007',0.003),
   ('FT-RDY-002','ING-010',0.012),('FT-RDY-002','ING-006',0.002),
   ('FT-CND-001','ING-011',0.180),('FT-CND-001','ING-013',0.060),('FT-CND-001','ING-006',0.004),('FT-CND-001','ING-010',0.010);

  -- primary source, optional unreliable alternative, shelf life, unit cost, receipt-test definition
  create temp table _cfg_source (ingredient_code text primary key, sup text, farm text, alt_sup text, alt_farm text,
                                 shelf int, cost numeric, ttype test_type, param text, unit text, lo numeric, hi numeric,
                                 v_lo numeric, v_hi numeric) on commit drop;
  insert into _cfg_source values
   ('ING-001','SUP-002','FRM-001',null,null,365,92,'moisture','Moisture content','%',null,14,10.5,13.2),
   ('ING-002','SUP-002','FRM-002',null,null,180,31,'moisture','Moisture content','%',null,14,10.0,13.0),
   ('ING-003','SUP-002','FRM-002','SUP-006','FRM-002',180,46,'moisture','Moisture content','%',null,14,10.2,13.4),
   ('ING-004','SUP-002','FRM-006',null,null,365,118,'moisture','Moisture content','%',null,14,9.5,12.8),
   ('ING-005','SUP-001','FRM-003',null,null,365,210,'chemical','Lead (Pb)','mg/kg',null,10,0.4,2.6),
   ('ING-006','SUP-001','FRM-004','SUP-006','FRM-004',270,265,'chemical','Aflatoxin B1','µg/kg',null,10,0.8,4.5),
   ('ING-007','SUP-001','FRM-007',null,null,365,340,'chemical','Lead (Pb)','mg/kg',null,10,0.3,1.9),
   ('ING-008','SUP-001','FRM-007',null,null,365,610,'chemical','Lead (Pb)','mg/kg',null,10,0.2,1.4),
   ('ING-009','SUP-003','FRM-005',null,null,4,56,'microbial','Total plate count','cfu/ml',null,200000,18000,90000),
   ('ING-010','SUP-005','FRM-010',null,null,270,185,'chemical','Free fatty acids','%',null,1.0,0.18,0.62),
   ('ING-011','SUP-004','FRM-009','SUP-006','FRM-009',10,24,'chemical','Chlorpyrifos residue','mg/kg',null,0.5,0.01,0.21),
   ('ING-012','SUP-004','FRM-008',null,null,180,142,'microbial','Yeast & mould','cfu/g',null,100,5,48),
   ('ING-013','SUP-005','FRM-011',null,null,270,64,'chemical','Sulphur dioxide','mg/kg',null,70,6,38),
   ('ING-014','SUP-001','FRM-007',null,null,365,2350,'chemical','Lead (Pb)','mg/kg',null,10,0.2,1.2);

  -- production plan: 8 thirty-day windows, ~3 runs per product per window
  create temp table _plan (id serial primary key, sku text, factory_code text, start_ts timestamptz, planned int,
                           win int, status batch_status default 'completed', batch_id uuid) on commit drop;
  for k in reverse 7 .. 0 loop
    w_start := d0 - k * 30 - 28;
    for r in select * from _cfg_product order by ord loop
      foreach v_off in array array[4, 13, 22] loop
        v_date := w_start + v_off + (r.ord % 2);
        continue when v_date >= d0;
        insert into _plan (sku, factory_code, start_ts, planned, win)
        values (r.sku, r.factory_code, v_date + time '06:00' + (r.ord % 3) * interval '1 hour',
                round(r.base_units * (0.85 + random()::numeric * 0.3) / 10) * 10, k);
      end loop;
    end loop;
  end loop;
  -- a run that is on the line right now (no output yet)
  insert into _plan (sku, factory_code, start_ts, planned, win, status)
  values ('FT-RDY-002','FAC-003', d0 + time '06:00', 600, 0, 'in_progress');

  -- ------------------------------------------------------------------ ingredient lots
  -- helper: insert one ingredient lot (+ its receipt test); returns via v_id
  for k in reverse 7 .. 0 loop
    w_start := d0 - k * 30 - 28;
    -- (a) shelf-stable ingredients: one lot per factory per window, sized for the window's plan
    for r in
      select s.*, p.factory_code, sum(p.planned * rc.per_unit) need
        from _plan p join _cfg_recipe rc on rc.sku = p.sku join _cfg_source s on s.ingredient_code = rc.ingredient_code
       where p.win = k and s.shelf > 15
       group by p.factory_code, s.ingredient_code
       order by p.factory_code, s.ingredient_code
    loop
      v_flaky := r.alt_sup is not null and random()::numeric < 0.32;
      for rr in select g from generate_series(1, 2) g loop          -- attempt 2 = replacement after a rejection
        v_sup  := case when v_flaky and rr.g = 1 then r.alt_sup else r.sup end;
        v_farm := case when v_flaky and rr.g = 1 then r.alt_farm else r.farm end;
        v_prom := w_start + case when rr.g = 1 then 1 else 2 end;
        v_recv_date := v_prom + case when v_flaky and rr.g = 1 then floor(random()::numeric * 4)::int
                                     when random()::numeric < 0.06 then 1 else 0 end;
        v_recv_date := least(v_recv_date, w_start + 4);
        v_ordered  := round(r.need * 1.15 + 1, 1);
        v_received := round(v_ordered * (1 - case when v_flaky and rr.g = 1 then 0.02 + random()::numeric * 0.06 else random()::numeric * 0.01 end), 1);
        v_fail := v_flaky and rr.g = 1 and random()::numeric < 0.35;
        n_il := n_il + 1;
        insert into ingredient_lot (lot_code, ingredient_id, supplier_id, farm_id, factory_id, harvest_date, promised_date,
                                    received_date, quantity_ordered, quantity_received, unit_cost, expiry_date, status)
        values (format('IL-%s-%s', to_char(v_recv_date, 'YYYY'), lpad(n_il::text, 4, '0')),
                (select id from ingredient where ingredient_code = r.ingredient_code),
                (select id from supplier where supplier_code = v_sup), (select id from farm where farm_code = v_farm),
                (select id from factory where factory_code = r.factory_code),
                v_recv_date - (5 + floor(random()::numeric * 35))::int, v_prom, v_recv_date, v_ordered, v_received,
                round(r.cost * (0.95 + random()::numeric * 0.1), 2), v_recv_date + r.shelf, 'accepted')
        returning id into v_id;
        n_qt := n_qt + 1;
        insert into quality_test (test_code, ingredient_lot_id, test_type, parameter, measured_value, unit, lower_limit, upper_limit,
                                  lab_name, inspector_name, tested_at)
        values (format('QT-%s-%s', to_char(v_recv_date, 'YYYY'), lpad(n_qt::text, 4, '0')), v_id, r.ttype, r.param,
                round(case when v_fail then r.hi * (1.1 + random()::numeric * 0.6) else r.v_lo + random()::numeric * (r.v_hi - r.v_lo) end, 3),
                r.unit, r.lo, r.hi,
                case when random()::numeric < 0.5 then 'Vardhan State Food Testing Laboratory' else 'AgriCert Labs Amrapur' end,
                (array['Dr. Meera Iyer','Rohan Kulkarni','Priya Nair','Aditya Rao'])[1 + floor(random()::numeric * 4)::int],
                v_recv_date + time '11:00');
        if v_fail then
          update ingredient_lot set status = 'rejected' where id = v_id;    -- trigger had quarantined it
        else
          exit;                                                              -- accepted: no replacement needed
        end if;
      end loop;
    end loop;
  end loop;

  -- (b) perishable ingredients (milk, tomato): a dedicated lot delivered the day before each run
  for r in
    select s.*, p.id plan_id, p.factory_code, p.start_ts, p.planned * rc.per_unit need
      from _plan p join _cfg_recipe rc on rc.sku = p.sku join _cfg_source s on s.ingredient_code = rc.ingredient_code
     where s.shelf <= 15 order by p.start_ts, p.id, s.ingredient_code
  loop
    v_flaky := r.alt_sup is not null and random()::numeric < 0.3;
    for rr in select g from generate_series(1, 2) g loop
      v_recv_date := r.start_ts::date - case when rr.g = 1 then 1 else 0 end;
      v_fail := v_flaky and rr.g = 1 and random()::numeric < 0.3;
      n_il := n_il + 1;
      v_ordered := round(r.need * 1.06 + 1, 1);
      insert into ingredient_lot (lot_code, ingredient_id, supplier_id, farm_id, factory_id, harvest_date, promised_date,
                                  received_date, quantity_ordered, quantity_received, unit_cost, expiry_date, status)
      values (format('IL-%s-%s', to_char(v_recv_date, 'YYYY'), lpad(n_il::text, 4, '0')),
              (select id from ingredient where ingredient_code = r.ingredient_code),
              (select id from supplier where supplier_code = case when v_flaky and rr.g = 1 then r.alt_sup else r.sup end),
              (select id from farm where farm_code = case when v_flaky and rr.g = 1 then r.alt_farm else r.farm end),
              (select id from factory where factory_code = r.factory_code),
              v_recv_date - 1, v_recv_date - case when v_flaky and rr.g = 1 and random()::numeric < 0.5 then 1 else 0 end,
              v_recv_date, v_ordered,
              round(v_ordered * (1 - case when v_flaky and rr.g = 1 then 0.02 + random()::numeric * 0.05 else random()::numeric * 0.008 end), 1),
              round(r.cost * (0.95 + random()::numeric * 0.1), 2), v_recv_date + r.shelf, 'accepted')
      returning id into v_id;
      n_qt := n_qt + 1;
      insert into quality_test (test_code, ingredient_lot_id, test_type, parameter, measured_value, unit, lower_limit, upper_limit,
                                lab_name, inspector_name, tested_at)
      values (format('QT-%s-%s', to_char(v_recv_date, 'YYYY'), lpad(n_qt::text, 4, '0')), v_id, r.ttype, r.param,
              round(case when v_fail then r.hi * (1.1 + random()::numeric * 0.6) else r.v_lo + random()::numeric * (r.v_hi - r.v_lo) end, 3),
              r.unit, r.lo, r.hi, 'FoodTrace QA Lab – ' || (select city from factory where factory_code = r.factory_code),
              (array['Dr. Meera Iyer','Rohan Kulkarni','Priya Nair','Aditya Rao'])[1 + floor(random()::numeric * 4)::int],
              v_recv_date + time '05:30');
      if v_fail then update ingredient_lot set status = 'rejected' where id = v_id; else exit; end if;
    end loop;
  end loop;

  -- ------------------------------------------------------------------ production batches
  for r in select p.*, cp.warehouses, pr.id product_id, pr.shelf_life_days, f.id factory_id
             from _plan p join _cfg_product cp on cp.sku = p.sku join product pr on pr.sku = p.sku
             join factory f on f.factory_code = p.factory_code
            order by p.start_ts, p.id loop
    n_pb := n_pb + 1;
    v_status := case when r.status = 'in_progress' then 'in_progress'::batch_status
                     when random()::numeric < 0.015 then 'rejected' else 'completed' end;
    insert into production_batch (batch_code, product_id, factory_id, line_no, planned_units, started_at, completed_at,
                                  status, supervisor_name)
    values (format('PB-%s-%s', to_char(r.start_ts, 'YYYY'), lpad(n_pb::text, 4, '0')), r.product_id, r.factory_id,
            1 + (n_pb % 3), r.planned, r.start_ts,
            case when v_status <> 'in_progress' then r.start_ts + interval '8 hours' end, v_status,
            case r.factory_code when 'FAC-001' then (array['Kiran Mehta','Swati Rane'])[1 + n_pb % 2]
                                when 'FAC-002' then (array['Deepak Sawant','Leena Fernandes'])[1 + n_pb % 2]
                                else (array['Arjun Chavan','Pooja Kamble'])[1 + n_pb % 2] end)
    returning id into v_id;
    update _plan set batch_id = v_id where id = r.id;

    -- consume ingredients FEFO, splitting across lots when the oldest lot runs out
    for rr in select rc.ingredient_code, round(r.planned * rc.per_unit, 3) need from _cfg_recipe rc where rc.sku = r.sku loop
      v_need := rr.need;
      for lot in
        select il.id, il.quantity_received - coalesce((select sum(quantity_used) from batch_input b where b.ingredient_lot_id = il.id), 0) remaining
          from ingredient_lot il join ingredient i on i.id = il.ingredient_id
         where i.ingredient_code = rr.ingredient_code and il.factory_id = r.factory_id and il.status = 'accepted'
           and il.received_date <= r.start_ts::date and il.expiry_date >= r.start_ts::date
         order by il.expiry_date, il.lot_code
      loop
        continue when lot.remaining <= 0;
        v_take := least(lot.remaining, v_need);
        insert into batch_input (batch_id, ingredient_lot_id, quantity_used, added_at) values (v_id, lot.id, v_take, r.start_ts);
        v_need := v_need - v_take;
        exit when v_need <= 0;
      end loop;
      if v_need > 0 then
        raise exception 'seed: not enough % for batch % (short %)', rr.ingredient_code, n_pb, v_need;
      end if;
    end loop;

    continue when v_status <> 'completed';

    -- pack into 1–2 finished lots and receive into the product's warehouse(s)
    v_units := round(r.planned * (0.94 + random()::numeric * 0.05));
    v_split := case when v_units > 2000 then 2 else 1 end;
    for rr in select g from generate_series(1, v_split) g loop
      n_fl := n_fl + 1;
      v_wh := r.warehouses[1 + (n_fl % array_length(r.warehouses, 1))];
      insert into finished_lot (lot_code, batch_id, quantity_units, packaged_on, expiry_date, qr_token)
      values (format('FL-%s-%s', to_char(r.start_ts, 'YYYY'), lpad(n_fl::text, 4, '0')), v_id,
              case when v_split = 1 then v_units when rr.g = 1 then round(v_units * 0.55) else v_units - round(v_units * 0.55) end,
              r.start_ts::date, r.start_ts::date + r.shelf_life_days,
              md5('foodtrace-qr-' || format('FL-%s-%s', to_char(r.start_ts, 'YYYY'), lpad(n_fl::text, 4, '0')))::uuid)
      returning id into v_lot;
      insert into inventory (warehouse_id, finished_lot_id) values ((select id from warehouse where warehouse_code = v_wh), v_lot)
      returning id into v_inv;
      insert into inventory_movement (inventory_id, movement_type, quantity_delta, reason, moved_at)
      values (v_inv, 'receipt', (select quantity_units from finished_lot where id = v_lot), 'Production receipt', r.start_ts + interval '12 hours');
      n_qt := n_qt + 1;
      v_fail := random()::numeric < 0.03;
      insert into quality_test (test_code, finished_lot_id, test_type, parameter, measured_value, unit, lower_limit, upper_limit,
                                lab_name, inspector_name, tested_at, notes)
      values (format('QT-%s-%s', to_char(r.start_ts, 'YYYY'), lpad(n_qt::text, 4, '0')), v_lot, 'microbial', 'Total plate count',
              round(case when v_fail then 12000 + random()::numeric * 18000 else 400 + random()::numeric * 5600 end), 'cfu/g', null, 10000,
              'FoodTrace QA Lab – ' || (select city from factory where id = r.factory_id),
              (array['Dr. Meera Iyer','Rohan Kulkarni','Priya Nair','Aditya Rao'])[1 + floor(random()::numeric * 4)::int],
              r.start_ts + interval '14 hours',
              case when v_fail then 'Lot held pending re-test and root-cause analysis.' end);
    end loop;
  end loop;

  -- ------------------------------------------------------------------ distribution (chronological)
  for v_date in select generate_series(d0 - 236, d0 - 1, interval '1 day')::date loop
    -- historical allergen-labelling recall (completed)
    if v_date = d0 - 120 then
      select fl.id into v_lot from finished_lot fl join production_batch pb on pb.id = fl.batch_id
        join product p on p.id = pb.product_id
       where p.sku = 'FT-CND-001' and fl.packaged_on between d0 - 185 and d0 - 150
       order by fl.packaged_on desc, fl.lot_code limit 1;
      if v_lot is not null then
        insert into recall (recall_code, title, hazard_type, severity, description, source_finished_lot_id, status,
                            opened_at, activated_at, closed_at)
        values (format('RC-%s-0001', to_char(v_date, 'YYYY')),
                'Undeclared peanut allergen on Tomato Jaggery Chutney label', 'allergen', 'high',
                'Retail labels printed without the "contains groundnut oil" allergen statement. Batch recalled from shelves and relabelled stock destroyed.',
                v_lot, 'completed', v_date + time '09:00', v_date + time '13:00', v_date + 25 + time '17:00')
        returning id into v_recall;
        insert into recall_lot (recall_id, finished_lot_id, units_at_recall, added_at)
        select v_recall, a.finished_lot_id, fl.quantity_units, v_date + time '13:00'
          from recall_affected_lots('finished_lot', v_lot) a join finished_lot fl on fl.id = a.finished_lot_id;
        update recall_lot set units_recovered = least(units_at_recall, units_recovered + round((units_at_recall - units_recovered) * 0.86))
         where recall_id = v_recall;
        insert into inventory_movement (inventory_id, movement_type, quantity_delta, reason, moved_at)
        select i.id, 'adjustment', -i.quantity_on_hand, 'Recalled stock destroyed under supervision', v_date + 6 + time '10:00'
          from inventory i join recall_lot rl on rl.finished_lot_id = i.finished_lot_id
         where rl.recall_id = v_recall and i.quantity_on_hand > 0;
      end if;
    end if;

    for r in select w.*, (w.storage_type = 'chilled') cold,
                    row_number() over (order by w.warehouse_code) idx from warehouse w order by w.warehouse_code loop
      v_step := case when r.cold then 2 else 3 end;
      continue when (d0 - v_date) % v_step <> (r.idx % v_step);

      -- dispose of stock that expired more than 5 days ago
      insert into inventory_movement (inventory_id, movement_type, quantity_delta, reason, moved_at)
      select i.id, 'adjustment', -i.quantity_on_hand, 'Expired stock disposed', v_date + time '17:00'
        from inventory i join finished_lot fl on fl.id = i.finished_lot_id
       where i.warehouse_id = r.id and i.quantity_on_hand > 0 and fl.expiry_date < v_date - 5;

      -- periodic rebalancing transfer Amrapur → Neelkanth
      if r.warehouse_code = 'WH-001' and (d0 - v_date) % 15 = 7 then
        select i.id, i.finished_lot_id, i.quantity_on_hand into rr
          from inventory i join finished_lot fl on fl.id = i.finished_lot_id
          join production_batch pb on pb.id = fl.batch_id join product p on p.id = pb.product_id
         where i.warehouse_id = r.id and p.sku = 'FT-SNK-001' and i.status = 'available' and fl.status = 'released'
           and fl.packaged_on < v_date and fl.expiry_date > v_date + 30 and i.quantity_on_hand >= 400
         order by i.quantity_on_hand desc limit 1;
        if found then
          insert into inventory (warehouse_id, finished_lot_id)
          values ((select id from warehouse where warehouse_code = 'WH-005'), rr.finished_lot_id)
          on conflict (warehouse_id, finished_lot_id) do nothing;
          v_units := round(rr.quantity_on_hand * 0.3);
          insert into inventory_movement (inventory_id, movement_type, quantity_delta, reason, moved_at) values
            (rr.id, 'transfer_out', -v_units, 'Rebalancing to Neelkanth Transit Depot', v_date + time '12:00'),
            ((select id from inventory where finished_lot_id = rr.finished_lot_id
                and warehouse_id = (select id from warehouse where warehouse_code = 'WH-005')),
             'transfer_in', v_units, 'Rebalancing from Amrapur Central DC', v_date + time '18:00');
        end if;
      end if;

      -- occasional handling damage
      if random()::numeric < 0.04 then
        select i.id, i.quantity_on_hand into rr from inventory i join finished_lot fl on fl.id = i.finished_lot_id
         where i.warehouse_id = r.id and i.quantity_on_hand >= 60 and fl.packaged_on < v_date order by random() limit 1;
        if found then
          insert into inventory_movement (inventory_id, movement_type, quantity_delta, reason, moved_at)
          values (rr.id, 'damage', -(5 + floor(random()::numeric * 30))::int,
                  (array['Pallet damaged during forklift handling','Crushed cartons found at stock count',
                         'Packaging puncture detected in racking'])[1 + floor(random()::numeric * 3)::int], v_date + time '15:00');
        end if;
      end if;

      -- one outbound shipment per schedule slot (two for the busy ambient DCs on alternate slots)
      for rr in select g from generate_series(1, case when r.warehouse_code in ('WH-001','WH-003') and (d0 - v_date) % 2 = 0 then 2 else 1 end) g loop
        v_retailer := (select id from retailer order by random() limit 1);
        v_disp := v_date + time '08:00' + (floor(random()::numeric * 90) || ' minutes')::interval + (rr.g - 1) * interval '3 hours';
        v_exp  := v_date + time '07:30' + (rr.g - 1) * interval '3 hours' + ((6 + floor(random()::numeric * 22)) || ' hours')::interval;
        -- arrival is measured from the ACTUAL dispatch: ~88% arrive before the promised time, ~12% run 3–11 h late
        v_arr  := v_disp + greatest(v_exp - v_disp, interval '2 hours') * (0.7 + random()::numeric * 0.25)
                  + case when random()::numeric < 0.12 then ((3 + floor(random()::numeric * 9)) || ' hours')::interval else interval '0' end;
        -- the last two days: long-haul runs still on the road, and one breakdown that is running late
        if v_date >= d0 - 3 and random()::numeric < 0.75 then
          v_exp := now_ts + ((4 + floor(random()::numeric * 26)) || ' hours')::interval;
          v_arr := v_exp + interval '1 hour';
        end if;
        if v_date >= d0 - 3 and r.warehouse_code = 'WH-001' and rr.g = 1
           and not exists (select 1 from shipment where status = 'delayed') then
          v_exp := now_ts - interval '3 hours';       -- overdue: vehicle breakdown → delayed
          v_arr := now_ts + interval '1 day';
        end if;
        v_sstatus := case when v_arr <= now_ts then 'delivered' when now_ts > v_exp then 'delayed' else 'in_transit' end;
        n_sh := n_sh + 1;
        v_code := format('SH-%s-%s', to_char(v_date, 'YYYY'), lpad(n_sh::text, 4, '0'));
        insert into shipment (shipment_code, origin_warehouse_id, retailer_id, carrier, vehicle_no, is_refrigerated,
                              min_temp_c, max_temp_c, status, planned_dispatch_at, dispatched_at, expected_arrival_at, delivered_at)
        values (v_code, r.id, v_retailer,
                (array['Vardhan Roadways','ColdLink Logistics','Sahyadri Freight Co.','Nandi Express Carriers'])[
                   case when r.cold then 2 else 1 + floor(random()::numeric * 4)::int end],
                format('VP-%s-%s %s', lpad((10 + floor(random()::numeric * 30))::text, 2, '0'),
                       chr(65 + floor(random()::numeric * 26)::int) || chr(65 + floor(random()::numeric * 26)::int),
                       lpad((1000 + floor(random()::numeric * 8999))::text, 4, '0')),
                r.cold, case when r.cold then 2 end, case when r.cold then 8 end,
                v_sstatus, v_date + time '07:30' + (rr.g - 1) * interval '3 hours', v_disp, v_exp,
                case when v_sstatus = 'delivered' then v_arr end)
        returning id into v_ship;

        -- pick 1–3 products in stock, ship a share of each, allocating lots FEFO
        for lot in
          select pb.product_id, p.shelf_life_days, sum(i.quantity_on_hand) avail
            from inventory i join finished_lot fl on fl.id = i.finished_lot_id
            join production_batch pb on pb.id = fl.batch_id join product p on p.id = pb.product_id
           where i.warehouse_id = r.id and i.status = 'available' and fl.status = 'released' and i.quantity_on_hand > 0
             and fl.packaged_on < v_date and fl.expiry_date > v_date
           group by pb.product_id, p.shelf_life_days order by random() limit (1 + floor(random()::numeric * 3))::int
        loop
          v_want := greatest(least(lot.avail, 40)::int,
                    ceil(lot.avail * case when lot.shelf_life_days <= 7 then 0.55 + random()::numeric * 0.2
                                          when lot.shelf_life_days <= 30 then 0.3 + random()::numeric * 0.15
                                          else 0.2 + random()::numeric * 0.15 end
                                   / case when r.warehouse_code in ('WH-001','WH-003') then 1.6 else 1 end)::int);
          for x in
            select i.id inv_id, fl.id lot_id, i.quantity_on_hand qty
              from inventory i join finished_lot fl on fl.id = i.finished_lot_id join production_batch pb on pb.id = fl.batch_id
             where i.warehouse_id = r.id and pb.product_id = lot.product_id and i.status = 'available' and fl.status = 'released'
               and i.quantity_on_hand > 0 and fl.packaged_on < v_date and fl.expiry_date > v_date
             order by fl.expiry_date, fl.lot_code
          loop
            exit when v_want <= 0;
            v_take := least(x.qty, v_want);
            insert into shipment_item (shipment_id, finished_lot_id, quantity_units) values (v_ship, x.lot_id, v_take);
            insert into inventory_movement (inventory_id, movement_type, quantity_delta, shipment_id, reason, moved_at)
            values (x.inv_id, 'dispatch', -v_take, v_ship, 'Shipment ' || v_code, v_disp);
            v_want := v_want - v_take::int;
          end loop;
        end loop;

        if not exists (select 1 from shipment_item where shipment_id = v_ship) then
          delete from shipment where id = v_ship;
          n_sh := n_sh - 1;
        end if;
      end loop;
    end loop;
  end loop;

  -- ------------------------------------------------------------------ cold-chain telemetry
  insert into temperature_reading (shipment_id, recorded_at, temperature_c, latitude, longitude)
  select s.id, t, round((3.4 + random()::numeric * 2.6)::numeric, 2),
         round((18.3 + random()::numeric * 0.6)::numeric, 6), round((73.7 + random()::numeric * 0.8)::numeric, 6)
    from shipment s, generate_series(s.dispatched_at, coalesce(s.delivered_at, now_ts), interval '90 minutes') t
   where s.is_refrigerated and s.dispatched_at is not null;

  -- SCENARIO 3: the latest delivered Mango Lassi shipment (≥2 days old) suffered a compressor failure
  select s.id into v_excursion from shipment s
   where s.is_refrigerated and s.status = 'delivered' and s.dispatched_at < now_ts - interval '2 days'
     and s.delivered_at - s.dispatched_at >= interval '8 hours'
     and exists (select 1 from shipment_item si join finished_lot fl on fl.id = si.finished_lot_id
                 join production_batch pb on pb.id = fl.batch_id join product p on p.id = pb.product_id
                 where si.shipment_id = s.id and p.sku = 'FT-BEV-002')
   order by s.dispatched_at desc limit 1;
  if v_excursion is not null then
    update temperature_reading t
       set temperature_c = round((9.2 + random()::numeric * 4.8)::numeric, 2)
      from shipment s
     where t.shipment_id = s.id and s.id = v_excursion
       and t.recorded_at between s.dispatched_at + interval '3 hours' and s.dispatched_at + interval '7 hours 30 minutes';
    insert into recall (recall_code, title, hazard_type, severity, description, source_shipment_id, status, opened_at)
    values (format('RC-%s-0002', to_char(d0, 'YYYY')),
            'Temperature excursion on refrigerated Mango Lassi shipment ' || (select shipment_code from shipment where id = v_excursion),
            'temperature_abuse', 'medium',
            'Reefer telemetry shows product above 8 °C for over four hours in transit (compressor fault reported by ColdLink Logistics). Investigating whether delivered units must be withdrawn.',
            v_excursion, 'investigating', now_ts - interval '20 hours');
  end if;

  -- ------------------------------------------------------------------ SCENARIO 2: contaminated turmeric
  select il.id into v_contam from ingredient_lot il join ingredient i on i.id = il.ingredient_id
    join factory f on f.id = il.factory_id
   where i.ingredient_code = 'ING-005' and f.factory_code = 'FAC-001' and il.status = 'accepted'
     and exists (select 1 from batch_input bi where bi.ingredient_lot_id = il.id)
   order by il.received_date desc limit 1;
  n_qt := n_qt + 1;
  insert into quality_test (test_code, ingredient_lot_id, test_type, parameter, measured_value, unit, upper_limit,
                            lab_name, inspector_name, tested_at, notes)
  values (format('QT-%s-%s', to_char(d0, 'YYYY'), lpad(n_qt::text, 4, '0')), v_contam, 'chemical', 'Lead (Pb)', 18.4, 'mg/kg', 10,
          'Vardhan State Food Testing Laboratory', 'Dr. Meera Iyer', now_ts - interval '2 days',
          'Routine market surveillance sample. Lead chromate adulteration suspected (bright colour, elevated Pb and Cr). Retained sample sealed.')
  returning id into v_test;

  -- ------------------------------------------------------------------ open orders & pending tests
  for k in 1 .. 3 loop
    n_il := n_il + 1;
    insert into ingredient_lot (lot_code, ingredient_id, supplier_id, farm_id, factory_id, harvest_date, promised_date,
                                quantity_ordered, unit_cost, expiry_date, status)
    select format('IL-%s-%s', to_char(d0, 'YYYY'), lpad(n_il::text, 4, '0')), i.id, s.id, f.id, fa.id,
           d0 - 3, d0 + 1 + k, round((400 + random()::numeric * 600)::numeric, 1), round(c.cost * 1.02, 2), d0 + 1 + k + c.shelf, 'pending'
      from _cfg_source c join ingredient i on i.ingredient_code = c.ingredient_code
      join supplier s on s.supplier_code = c.sup join farm f on f.farm_code = c.farm
      join factory fa on fa.factory_code = case k when 1 then 'FAC-001' when 2 then 'FAC-003' else 'FAC-001' end
     where c.ingredient_code = case k when 1 then 'ING-001' when 2 then 'ING-004' else 'ING-005' end;
  end loop;

  for rr in select fl.id, fl.lot_code from finished_lot fl order by fl.packaged_on desc, fl.lot_code limit 2 loop
    n_qt := n_qt + 1;
    insert into quality_test (test_code, finished_lot_id, test_type, parameter, lab_name, inspector_name, tested_at, notes)
    values (format('QT-%s-%s', to_char(d0, 'YYYY'), lpad(n_qt::text, 4, '0')), rr.id, 'sensory', 'Sensory panel (colour, aroma, texture)',
            'FoodTrace QA Lab – Central', 'Priya Nair', now_ts - interval '3 hours', 'Awaiting panel results.');
  end loop;

  -- ------------------------------------------------------------------ planned shipments for tomorrow (dispatch demo)
  for r in select w.* from warehouse w where w.warehouse_code in ('WH-001','WH-002','WH-003') order by w.warehouse_code loop
    n_sh := n_sh + 1;
    insert into shipment (shipment_code, origin_warehouse_id, retailer_id, carrier, vehicle_no, is_refrigerated, min_temp_c, max_temp_c,
                          status, planned_dispatch_at, expected_arrival_at)
    values (format('SH-%s-%s', to_char(d0, 'YYYY'), lpad(n_sh::text, 4, '0')), r.id,
            (select id from retailer order by random() limit 1),
            case when r.storage_type = 'chilled' then 'ColdLink Logistics' else 'Vardhan Roadways' end,
            'VP-21-FT ' || lpad((4000 + n_sh)::text, 4, '0'), r.storage_type = 'chilled',
            case when r.storage_type = 'chilled' then 2 end, case when r.storage_type = 'chilled' then 8 end,
            'planned', d0 + 1 + time '08:00', d0 + 1 + time '20:00')
    returning id into v_ship;
    insert into shipment_item (shipment_id, finished_lot_id, quantity_units)
    select v_ship, pick.id, least(pick.quantity_on_hand, 120)
      from (select distinct on (pb.product_id) fl.id, i.quantity_on_hand
              from inventory i join finished_lot fl on fl.id = i.finished_lot_id join production_batch pb on pb.id = fl.batch_id
             where i.warehouse_id = r.id and i.status = 'available' and fl.status = 'released'
               and i.quantity_on_hand > 0 and fl.expiry_date > d0 + 1
             order by pb.product_id, fl.expiry_date, fl.lot_code) pick
     limit 2;
    if not exists (select 1 from shipment_item where shipment_id = v_ship) then delete from shipment where id = v_ship; end if;
  end loop;

  -- ------------------------------------------------------------------ housekeeping
  perform setval('public.doc_number_seq', 5000, false);   -- next_code() continues above all seeded numbers

  update profile p set
    supplier_id  = (select id from supplier  where supplier_code  = l.supplier_code),
    factory_id   = (select id from factory   where factory_code   = l.factory_code),
    warehouse_id = (select id from warehouse where warehouse_code = l.warehouse_code),
    retailer_id  = (select id from retailer  where retailer_code  = l.retailer_code)
  from _links l where l.id = p.id;

  perform set_config('app.seeding', 'off', true);

  return jsonb_build_object(
    'farms', (select count(*) from farm), 'suppliers', (select count(*) from supplier),
    'ingredient_lots', (select count(*) from ingredient_lot), 'production_batches', (select count(*) from production_batch),
    'finished_lots', (select count(*) from finished_lot), 'quality_tests', (select count(*) from quality_test),
    'shipments', (select count(*) from shipment), 'movements', (select count(*) from inventory_movement),
    'temperature_readings', (select count(*) from temperature_reading), 'recalls', (select count(*) from recall),
    'contaminated_lot', (select lot_code from ingredient_lot where id = v_contam),
    'cold_chain_shipment', (select shipment_code from shipment where id = v_excursion));
end $$;

revoke all on function app.seed_demo_data() from public, anon, authenticated;
