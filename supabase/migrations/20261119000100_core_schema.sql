-- =============================================================================
-- FoodTrace — 0100 core schema
-- 21 tables: 15 core entities (incl. BATCH_INPUT) + 2 associative + 1 weak + 3 supporting.
-- =============================================================================

-- ---------- enumerated domains ----------------------------------------------
create type public.app_role as enum
  ('super_admin','supplier','manufacturer','warehouse_manager','retailer','quality_inspector');
create type public.farm_certification as enum ('organic','gap','conventional');
create type public.supplier_status as enum ('active','suspended');
create type public.ingredient_category as enum
  ('grain','pulse','spice','dairy','oil','produce','sweetener','additive');
create type public.measure_unit as enum ('kg','l');
create type public.storage_condition as enum ('ambient','chilled','frozen');
create type public.ingredient_lot_status as enum ('pending','accepted','quarantined','rejected');
create type public.product_category as enum
  ('snacks','beverages','dairy','ready_meals','staples','condiments','bakery');
create type public.net_unit as enum ('g','ml');
create type public.batch_status as enum ('planned','in_progress','completed','on_hold','rejected');
create type public.finished_lot_status as enum ('released','on_hold','quarantined','recalled');
create type public.test_type as enum
  ('microbial','chemical','allergen','physical','sensory','moisture','temperature');
create type public.test_result as enum ('pending','pass','fail');
create type public.inventory_status as enum ('available','quarantined','hold');
create type public.movement_type as enum
  ('receipt','dispatch','transfer_in','transfer_out','adjustment','damage','recall_return');
create type public.retailer_type as enum ('supermarket','kirana','ecommerce','horeca');
create type public.shipment_status as enum ('planned','in_transit','delivered','delayed','cancelled');
create type public.hazard_type as enum
  ('microbial','chemical','allergen','physical','temperature_abuse','foreign_matter','labelling');
create type public.severity_level as enum ('low','medium','high','critical');
create type public.recall_status as enum ('investigating','active','completed','cancelled');
create type public.recall_action_status as enum ('pending','quarantined','recovered');

-- ---------- 1. FARM -----------------------------------------------------------
create table public.farm (
  id             uuid primary key default gen_random_uuid(),
  farm_code      text not null unique check (farm_code ~ '^FRM-[0-9]{3,}$'),
  name           text not null check (length(trim(name)) > 1),
  owner_name     text not null,
  village        text not null,
  district       text not null,
  state          text not null,
  latitude       numeric(9,6) not null check (latitude between -90 and 90),
  longitude      numeric(9,6) not null check (longitude between -180 and 180),
  area_hectares  numeric(10,2) not null check (area_hectares > 0),
  certification  public.farm_certification not null default 'conventional',
  created_at     timestamptz not null default now()
);

-- ---------- 2. SUPPLIER ---------------------------------------------------------
create table public.supplier (
  id             uuid primary key default gen_random_uuid(),
  supplier_code  text not null unique check (supplier_code ~ '^SUP-[0-9]{3,}$'),
  name           text not null unique,
  gstin          text not null unique check (gstin ~ '^[0-9]{2}[A-Z0-9]{13}$'),
  contact_person text not null,
  email          text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone          text not null,
  city           text not null,
  status         public.supplier_status not null default 'active',
  onboarded_on   date not null default current_date,
  created_at     timestamptz not null default now()
);

-- ---------- 3. INGREDIENT -----------------------------------------------------------
create table public.ingredient (
  id                uuid primary key default gen_random_uuid(),
  ingredient_code   text not null unique check (ingredient_code ~ '^ING-[0-9]{3,}$'),
  name              text not null unique,
  category          public.ingredient_category not null,
  unit              public.measure_unit not null default 'kg',
  is_allergen       boolean not null default false,
  allergen_note     text,
  storage_condition public.storage_condition not null default 'ambient',
  created_at        timestamptz not null default now(),
  constraint ingredient_allergen_note_chk check (is_allergen or allergen_note is null)
);

-- ---------- 5. FACTORY ------------------------------------------------------------------
create table public.factory (
  id                   uuid primary key default gen_random_uuid(),
  factory_code         text not null unique check (factory_code ~ '^FAC-[0-9]{3,}$'),
  name                 text not null unique,
  city                 text not null,
  fssai_license        text not null unique check (fssai_license ~ '^[0-9]{14}$'),
  daily_capacity_units integer not null check (daily_capacity_units > 0),
  is_active            boolean not null default true,
  created_at           timestamptz not null default now()
);

-- ---------- 4. INGREDIENT_LOT ---------------------------------------------------------
create table public.ingredient_lot (
  id                uuid primary key default gen_random_uuid(),
  lot_code          text not null unique check (lot_code ~ '^IL-[0-9]{4}-[0-9]{3,}$'),
  ingredient_id     uuid not null references public.ingredient(id) on delete restrict,
  supplier_id       uuid not null references public.supplier(id)   on delete restrict,
  farm_id           uuid not null references public.farm(id)       on delete restrict,
  factory_id        uuid not null references public.factory(id)    on delete restrict,
  harvest_date      date not null,
  promised_date     date not null,
  received_date     date,
  quantity_ordered  numeric(12,3) not null check (quantity_ordered > 0),
  quantity_received numeric(12,3) not null default 0 check (quantity_received >= 0),
  unit_cost         numeric(12,2) not null check (unit_cost >= 0),
  expiry_date       date not null,
  status            public.ingredient_lot_status not null default 'pending',
  created_at        timestamptz not null default now(),
  constraint ingredient_lot_harvest_before_receipt check (received_date is null or harvest_date <= received_date),
  constraint ingredient_lot_expiry_after_harvest  check (expiry_date > harvest_date),
  constraint ingredient_lot_received_qty_chk      check (received_date is not null or quantity_received = 0),
  constraint ingredient_lot_accepted_needs_receipt check (status in ('pending','rejected') or received_date is not null)
);

-- ---------- 8. PRODUCT ----------------------------------------------------------------
create table public.product (
  id                uuid primary key default gen_random_uuid(),
  sku               text not null unique check (sku ~ '^FT-[A-Z]{2,4}-[0-9]{3}$'),
  name              text not null unique,
  category          public.product_category not null,
  net_quantity      numeric(10,2) not null check (net_quantity > 0),
  net_unit          public.net_unit not null,
  shelf_life_days   integer not null check (shelf_life_days between 1 and 1095),
  storage_condition public.storage_condition not null default 'ambient',
  min_stock_units   integer not null default 0 check (min_stock_units >= 0),
  description       text not null default '',
  image_path        text,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now()
);

-- ---------- 6. PRODUCTION_BATCH ----------------------------------------------------------
create table public.production_batch (
  id              uuid primary key default gen_random_uuid(),
  batch_code      text not null unique check (batch_code ~ '^PB-[0-9]{4}-[0-9]{3,}$'),
  product_id      uuid not null references public.product(id) on delete restrict,
  factory_id      uuid not null references public.factory(id) on delete restrict,
  line_no         smallint not null default 1 check (line_no between 1 and 20),
  planned_units   integer not null check (planned_units > 0),
  started_at      timestamptz not null default now(),
  completed_at    timestamptz,
  status          public.batch_status not null default 'in_progress',
  supervisor_name text not null,
  created_by      uuid,                     -- FK to profile added after profile exists
  created_at      timestamptz not null default now(),
  constraint batch_completion_chronology check (completed_at is null or completed_at >= started_at),
  constraint batch_completed_has_time   check (status <> 'completed' or completed_at is not null)
);

-- ---------- 7. BATCH_INPUT (associative: CONSUMES) ---------------------------------------
create table public.batch_input (
  batch_id          uuid not null references public.production_batch(id) on delete cascade,
  ingredient_lot_id uuid not null references public.ingredient_lot(id)   on delete restrict,
  quantity_used     numeric(12,3) not null check (quantity_used > 0),
  added_at          timestamptz not null default now(),
  primary key (batch_id, ingredient_lot_id)
);

-- ---------- 9. FINISHED_LOT -------------------------------------------------------------
create table public.finished_lot (
  id             uuid primary key default gen_random_uuid(),
  lot_code       text not null unique check (lot_code ~ '^FL-[0-9]{4}-[0-9]{3,}$'),
  batch_id       uuid not null references public.production_batch(id) on delete restrict,
  quantity_units integer not null check (quantity_units > 0),
  packaged_on    date not null,
  expiry_date    date not null,
  status         public.finished_lot_status not null default 'released',
  qr_token       uuid not null unique default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  constraint finished_lot_expiry_after_pack check (expiry_date > packaged_on)
);

-- ---------- 10. QUALITY_TEST ------------------------------------------------------------
create table public.quality_test (
  id                uuid primary key default gen_random_uuid(),
  test_code         text not null unique check (test_code ~ '^QT-[0-9]{4}-[0-9]{3,}$'),
  ingredient_lot_id uuid references public.ingredient_lot(id) on delete restrict,
  finished_lot_id   uuid references public.finished_lot(id)   on delete restrict,
  test_type         public.test_type not null,
  parameter         text not null,
  measured_value    numeric(14,4),
  unit              text,
  lower_limit       numeric(14,4),
  upper_limit       numeric(14,4),
  result            public.test_result not null default 'pending',
  lab_name          text not null,
  inspector_name    text not null,
  tested_at         timestamptz not null default now(),
  notes             text,
  recorded_by       uuid,
  created_at        timestamptz not null default now(),
  constraint quality_test_exactly_one_subject check (num_nonnulls(ingredient_lot_id, finished_lot_id) = 1),
  constraint quality_test_limits_order check (lower_limit is null or upper_limit is null or lower_limit <= upper_limit),
  constraint quality_test_value_has_unit check (measured_value is null or unit is not null)
);

-- ---------- 11. WAREHOUSE --------------------------------------------------------------
create table public.warehouse (
  id             uuid primary key default gen_random_uuid(),
  warehouse_code text not null unique check (warehouse_code ~ '^WH-[0-9]{3,}$'),
  name           text not null unique,
  city           text not null,
  storage_type   public.storage_condition not null,
  capacity_units integer not null check (capacity_units > 0),
  min_temp_c     numeric(5,2) not null,
  max_temp_c     numeric(5,2) not null,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  constraint warehouse_temp_range check (min_temp_c < max_temp_c)
);

-- ---------- 12. INVENTORY ---------------------------------------------------------------
create table public.inventory (
  id               uuid primary key default gen_random_uuid(),
  warehouse_id     uuid not null references public.warehouse(id)    on delete restrict,
  finished_lot_id  uuid not null references public.finished_lot(id) on delete restrict,
  quantity_on_hand integer not null default 0 check (quantity_on_hand >= 0),   -- no negative stock, ever
  status           public.inventory_status not null default 'available',
  updated_at       timestamptz not null default now(),
  constraint inventory_one_row_per_lot_location unique (warehouse_id, finished_lot_id)
);

-- ---------- 14. RETAILER ----------------------------------------------------------------
create table public.retailer (
  id            uuid primary key default gen_random_uuid(),
  retailer_code text not null unique check (retailer_code ~ '^RET-[0-9]{3,}$'),
  name          text not null unique,
  retailer_type public.retailer_type not null,
  city          text not null,
  address       text not null,
  contact_email text not null check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone         text not null,
  created_at    timestamptz not null default now()
);

-- ---------- 13. SHIPMENT ----------------------------------------------------------------
create table public.shipment (
  id                  uuid primary key default gen_random_uuid(),
  shipment_code       text not null unique check (shipment_code ~ '^SH-[0-9]{4}-[0-9]{3,}$'),
  origin_warehouse_id uuid not null references public.warehouse(id) on delete restrict,
  retailer_id         uuid not null references public.retailer(id)  on delete restrict,
  carrier             text not null,
  vehicle_no          text not null,
  is_refrigerated     boolean not null default false,
  min_temp_c          numeric(5,2),
  max_temp_c          numeric(5,2),
  status              public.shipment_status not null default 'planned',
  planned_dispatch_at timestamptz not null,
  dispatched_at       timestamptz,
  expected_arrival_at timestamptz not null,
  delivered_at        timestamptz,
  created_at          timestamptz not null default now(),
  constraint shipment_cold_chain_range check (
    (is_refrigerated and min_temp_c is not null and max_temp_c is not null and min_temp_c < max_temp_c)
    or (not is_refrigerated and min_temp_c is null and max_temp_c is null)),
  constraint shipment_arrival_after_plan check (expected_arrival_at > planned_dispatch_at),
  constraint shipment_delivery_after_dispatch check (delivered_at is null or (dispatched_at is not null and delivered_at >= dispatched_at)),
  constraint shipment_status_timestamps check (
    (status = 'planned'   and dispatched_at is null and delivered_at is null) or
    (status in ('in_transit','delayed') and dispatched_at is not null and delivered_at is null) or
    (status = 'delivered' and delivered_at is not null) or
    (status = 'cancelled' and delivered_at is null))
);

-- ---------- SHIPMENT_ITEM (associative: CARRIES) ----------------------------------------
create table public.shipment_item (
  shipment_id     uuid not null references public.shipment(id)     on delete cascade,
  finished_lot_id uuid not null references public.finished_lot(id) on delete restrict,
  quantity_units  integer not null check (quantity_units > 0),
  primary key (shipment_id, finished_lot_id)
);

-- ---------- TEMPERATURE_READING (weak entity of SHIPMENT) --------------------------------
create table public.temperature_reading (
  shipment_id   uuid not null references public.shipment(id) on delete cascade,
  recorded_at   timestamptz not null,
  temperature_c numeric(5,2) not null check (temperature_c between -40 and 70),
  latitude      numeric(9,6),
  longitude     numeric(9,6),
  primary key (shipment_id, recorded_at)
);

-- ---------- PROFILE (supporting: auth user ↔ role ↔ organisation) -----------------------
create table public.profile (
  id           uuid primary key references auth.users(id) on delete cascade,
  full_name    text not null default '',
  role         public.app_role not null default 'retailer',
  supplier_id  uuid references public.supplier(id)  on delete set null,
  factory_id   uuid references public.factory(id)   on delete set null,
  warehouse_id uuid references public.warehouse(id) on delete set null,
  retailer_id  uuid references public.retailer(id)  on delete set null,
  created_at   timestamptz not null default now(),
  -- an organisation link must match the role (at most one, and only the right kind)
  constraint profile_org_matches_role check (
    num_nonnulls(supplier_id, factory_id, warehouse_id, retailer_id) <= 1
    and (supplier_id  is null or role = 'supplier')
    and (factory_id   is null or role = 'manufacturer')
    and (warehouse_id is null or role = 'warehouse_manager')
    and (retailer_id  is null or role = 'retailer'))
);

alter table public.production_batch
  add constraint production_batch_created_by_fkey foreign key (created_by) references public.profile(id) on delete set null;
alter table public.quality_test
  add constraint quality_test_recorded_by_fkey foreign key (recorded_by) references public.profile(id) on delete set null;

-- ---------- INVENTORY_MOVEMENT (supporting: stock ledger) -------------------------------
create table public.inventory_movement (
  id             bigint generated always as identity primary key,
  inventory_id   uuid not null references public.inventory(id) on delete restrict,
  movement_type  public.movement_type not null,
  quantity_delta integer not null check (quantity_delta <> 0),
  shipment_id    uuid references public.shipment(id) on delete restrict,
  reason         text,
  moved_at       timestamptz not null default now(),
  moved_by       uuid references public.profile(id) on delete set null,
  constraint movement_sign_matches_type check (
    (movement_type in ('receipt','transfer_in','recall_return') and quantity_delta > 0) or
    (movement_type in ('dispatch','transfer_out','damage') and quantity_delta < 0) or
    (movement_type = 'adjustment')),
  constraint movement_dispatch_has_shipment check (movement_type <> 'dispatch' or shipment_id is not null),
  constraint movement_adjustment_has_reason check (movement_type not in ('adjustment','damage') or reason is not null)
);

-- ---------- 15. RECALL -----------------------------------------------------------------
create table public.recall (
  id                       uuid primary key default gen_random_uuid(),
  recall_code              text not null unique check (recall_code ~ '^RC-[0-9]{4}-[0-9]{3,}$'),
  title                    text not null check (length(trim(title)) > 3),
  hazard_type              public.hazard_type not null,
  severity                 public.severity_level not null,
  description              text not null,
  source_ingredient_lot_id uuid references public.ingredient_lot(id) on delete restrict,
  source_finished_lot_id   uuid references public.finished_lot(id)   on delete restrict,
  source_shipment_id       uuid references public.shipment(id)       on delete restrict,
  quality_test_id          uuid references public.quality_test(id)   on delete set null,
  status                   public.recall_status not null default 'investigating',
  is_simulation            boolean not null default false,
  opened_by                uuid references public.profile(id) on delete set null,
  opened_at                timestamptz not null default now(),
  activated_at             timestamptz,
  closed_at                timestamptz,
  constraint recall_exactly_one_source check (
    num_nonnulls(source_ingredient_lot_id, source_finished_lot_id, source_shipment_id) = 1),
  constraint recall_status_timestamps check (
    (status = 'investigating' and activated_at is null and closed_at is null) or
    (status = 'active'    and activated_at is not null and closed_at is null) or
    (status = 'completed' and activated_at is not null and closed_at is not null) or
    (status = 'cancelled' and closed_at is not null)),
  constraint recall_chronology check (
    (activated_at is null or activated_at >= opened_at) and
    (closed_at is null or closed_at >= opened_at))
);

-- ---------- RECALL_LOT (associative: AFFECTS) -------------------------------------------
create table public.recall_lot (
  recall_id       uuid not null references public.recall(id)       on delete cascade,
  finished_lot_id uuid not null references public.finished_lot(id) on delete restrict,
  units_at_recall integer not null check (units_at_recall >= 0),
  units_recovered integer not null default 0,
  action_status   public.recall_action_status not null default 'pending',
  added_at        timestamptz not null default now(),
  primary key (recall_id, finished_lot_id),
  constraint recall_lot_recovered_range check (units_recovered between 0 and units_at_recall)
);

-- ---------- AUDIT_LOG (supporting: system) ----------------------------------------------
create table public.audit_log (
  id         bigint generated always as identity primary key,
  table_name text not null,
  record_id  text not null,
  action     text not null check (action in ('INSERT','UPDATE','DELETE')),
  old_data   jsonb,
  new_data   jsonb,
  actor_id   uuid,
  at         timestamptz not null default now()
);

-- =============================================================================
-- Indexes: FK columns used in joins/traces + frequent filters only.
-- (PK/UNIQUE columns are already indexed.)
-- =============================================================================
create index ingredient_lot_ingredient_idx on public.ingredient_lot (ingredient_id);
create index ingredient_lot_supplier_idx   on public.ingredient_lot (supplier_id);
create index ingredient_lot_farm_idx       on public.ingredient_lot (farm_id);
create index ingredient_lot_factory_idx    on public.ingredient_lot (factory_id);
create index ingredient_lot_received_idx   on public.ingredient_lot (received_date);
create index ingredient_lot_status_idx     on public.ingredient_lot (status) where status <> 'accepted';

create index batch_product_idx  on public.production_batch (product_id);
create index batch_factory_idx  on public.production_batch (factory_id, started_at desc);
create index batch_started_idx  on public.production_batch (started_at);

-- forward trace walks ingredient_lot -> batch_input (PK leads with batch_id, so add the reverse)
create index batch_input_lot_idx on public.batch_input (ingredient_lot_id);

create index finished_lot_batch_idx  on public.finished_lot (batch_id);
create index finished_lot_expiry_idx on public.finished_lot (expiry_date);
create index finished_lot_status_idx on public.finished_lot (status) where status <> 'released';

create index quality_test_ingredient_lot_idx on public.quality_test (ingredient_lot_id) where ingredient_lot_id is not null;
create index quality_test_finished_lot_idx   on public.quality_test (finished_lot_id)   where finished_lot_id is not null;
create index quality_test_result_date_idx    on public.quality_test (result, tested_at desc);

create index inventory_lot_idx    on public.inventory (finished_lot_id);
create index inventory_status_idx on public.inventory (status) where status <> 'available';

create index movement_inventory_idx on public.inventory_movement (inventory_id, moved_at desc);
create index movement_shipment_idx  on public.inventory_movement (shipment_id) where shipment_id is not null;
create index movement_moved_at_idx  on public.inventory_movement (moved_at);

create index shipment_origin_idx   on public.shipment (origin_warehouse_id);
create index shipment_retailer_idx on public.shipment (retailer_id);
create index shipment_status_idx   on public.shipment (status, planned_dispatch_at desc);

create index shipment_item_lot_idx on public.shipment_item (finished_lot_id);

create index recall_status_idx          on public.recall (status, opened_at desc);
create index recall_src_ing_idx         on public.recall (source_ingredient_lot_id) where source_ingredient_lot_id is not null;
create index recall_src_fin_idx         on public.recall (source_finished_lot_id)   where source_finished_lot_id is not null;
create index recall_src_ship_idx        on public.recall (source_shipment_id)       where source_shipment_id is not null;
create index recall_quality_test_idx    on public.recall (quality_test_id)          where quality_test_id is not null;
create index recall_lot_finished_lot_idx on public.recall_lot (finished_lot_id);

create index audit_log_record_idx on public.audit_log (table_name, record_id);
create index audit_log_at_idx     on public.audit_log (at desc);

create index profile_supplier_idx  on public.profile (supplier_id)  where supplier_id  is not null;
create index profile_factory_idx   on public.profile (factory_id)   where factory_id   is not null;
create index profile_warehouse_idx on public.profile (warehouse_id) where warehouse_id is not null;
create index profile_retailer_idx  on public.profile (retailer_id)  where retailer_id  is not null;

comment on table public.inventory is
  'Stock balance per (warehouse, finished lot). Controlled redundancy: equals Σ inventory_movement.quantity_delta; written only by trg_apply_movement.';
comment on table public.temperature_reading is 'Weak entity of SHIPMENT: identified by (shipment_id, recorded_at).';
comment on table public.batch_input is 'Associative entity CONSUMES: production batch M:N ingredient lot.';
comment on table public.shipment_item is 'Associative entity CARRIES: shipment M:N finished lot.';
comment on table public.recall_lot is 'Associative entity AFFECTS: recall M:N finished lot, with snapshot + recovery progress.';
