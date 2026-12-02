-- =============================================================================
-- FoodTrace — 0200 helper functions & triggers
-- `app` is a private schema (not exposed through the Supabase Data API).
-- =============================================================================
create schema if not exists app;
grant usage on schema app to authenticated, anon, service_role;

-- ---------- identity helpers (SECURITY DEFINER: read profile without RLS recursion) ----
create or replace function app.my_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profile p where p.id = auth.uid()
$$;

create or replace function app.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role = 'super_admin' from public.profile p where p.id = auth.uid()), false)
$$;

create or replace function app.has_role(variadic roles public.app_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role = any(roles) from public.profile p where p.id = auth.uid()), false)
$$;

create or replace function app.my_supplier_id()  returns uuid language sql stable security definer set search_path = '' as $$ select supplier_id  from public.profile where id = auth.uid() $$;
create or replace function app.my_factory_id()   returns uuid language sql stable security definer set search_path = '' as $$ select factory_id   from public.profile where id = auth.uid() $$;
create or replace function app.my_warehouse_id() returns uuid language sql stable security definer set search_path = '' as $$ select warehouse_id from public.profile where id = auth.uid() $$;
create or replace function app.my_retailer_id()  returns uuid language sql stable security definer set search_path = '' as $$ select retailer_id  from public.profile where id = auth.uid() $$;

-- A finished lot is visible to a supplier if it was made from one of its ingredient lots.
create or replace function app.lot_uses_supplier(p_finished_lot_id uuid, p_supplier_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.finished_lot fl
    join public.batch_input bi   on bi.batch_id = fl.batch_id
    join public.ingredient_lot il on il.id = bi.ingredient_lot_id
    where fl.id = p_finished_lot_id and il.supplier_id = p_supplier_id)
$$;

-- A finished lot is visible to a retailer if any (non-cancelled) shipment to it carried the lot.
create or replace function app.lot_shipped_to_retailer(p_finished_lot_id uuid, p_retailer_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.shipment_item si
    join public.shipment s on s.id = si.shipment_id
    where si.finished_lot_id = p_finished_lot_id and s.retailer_id = p_retailer_id and s.status <> 'cancelled')
$$;

create or replace function app.batch_uses_supplier(p_batch_id uuid, p_supplier_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.batch_input bi join public.ingredient_lot il on il.id = bi.ingredient_lot_id
    where bi.batch_id = p_batch_id and il.supplier_id = p_supplier_id)
$$;

grant execute on all functions in schema app to authenticated;

-- =============================================================================
-- T1. Audit trail
-- Args: the key column names of the table (composite keys are joined with ':').
-- =============================================================================
create or replace function app.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row  jsonb := to_jsonb(coalesce(new, old));
  v_key  text  := '';
  i      int;
begin
  if current_setting('app.seeding', true) = 'on' then
    return coalesce(new, old);
  end if;
  for i in 0 .. tg_nargs - 1 loop
    v_key := v_key || case when i > 0 then ':' else '' end || coalesce(v_row ->> tg_argv[i], '');
  end loop;
  -- skip no-op updates
  if tg_op = 'UPDATE' and to_jsonb(new) = to_jsonb(old) then
    return new;
  end if;
  insert into public.audit_log (table_name, record_id, action, old_data, new_data, actor_id)
  values (tg_table_name, v_key, tg_op,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end,
          auth.uid());
  return coalesce(new, old);
end $$;

do $$
declare r record;
begin
  for r in select * from (values
      ('farm','id'),('supplier','id'),('ingredient','id'),('ingredient_lot','id'),('factory','id'),
      ('product','id'),('production_batch','id'),('finished_lot','id'),('quality_test','id'),
      ('warehouse','id'),('inventory','id'),('retailer','id'),('shipment','id'),('recall','id'),
      ('profile','id'),
      ('batch_input','batch_id'',''ingredient_lot_id'),
      ('shipment_item','shipment_id'',''finished_lot_id'),
      ('recall_lot','recall_id'',''finished_lot_id')) t(tbl, keys)
  loop
    execute format('create trigger trg_audit after insert or update or delete on public.%I
                    for each row execute function app.audit_row(''%s'')', r.tbl, r.keys);
  end loop;
end $$;

-- =============================================================================
-- T2. Inventory ledger: every movement is validated and applied to the balance
--     row under a row lock. This is the ONLY path that changes quantity_on_hand.
-- =============================================================================
create or replace function app.apply_inventory_movement() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_inv  public.inventory%rowtype;
  v_lot  public.finished_lot%rowtype;
begin
  select * into v_inv from public.inventory where id = new.inventory_id for update;   -- serialises concurrent movers
  if not found then
    raise exception 'inventory row % does not exist', new.inventory_id using errcode = 'foreign_key_violation';
  end if;
  select * into v_lot from public.finished_lot where id = v_inv.finished_lot_id;

  -- outbound saleable movements must come from clean, unexpired, released stock
  if new.movement_type in ('dispatch','transfer_out') then
    if v_inv.status <> 'available' then
      raise exception 'cannot % lot %: inventory is %', new.movement_type, v_lot.lot_code, v_inv.status
        using errcode = 'check_violation', hint = 'Quarantined or held stock cannot leave the warehouse.';
    end if;
    if v_lot.status <> 'released' then
      raise exception 'cannot % lot %: lot status is %', new.movement_type, v_lot.lot_code, v_lot.status
        using errcode = 'check_violation';
    end if;
    if v_lot.expiry_date < new.moved_at::date then
      raise exception 'cannot % lot %: expired on %', new.movement_type, v_lot.lot_code, v_lot.expiry_date
        using errcode = 'check_violation';
    end if;
  end if;

  if v_inv.quantity_on_hand + new.quantity_delta < 0 then
    raise exception 'insufficient stock for lot % (on hand %, requested %)',
      v_lot.lot_code, v_inv.quantity_on_hand, -new.quantity_delta
      using errcode = 'check_violation';
  end if;

  new.moved_by := coalesce(new.moved_by, auth.uid());
  perform set_config('app.via_ledger', 'on', true);
  update public.inventory
     set quantity_on_hand = quantity_on_hand + new.quantity_delta,
         updated_at = greatest(updated_at, new.moved_at)
   where id = v_inv.id;
  perform set_config('app.via_ledger', 'off', true);
  return new;
end $$;

create trigger trg_apply_movement before insert on public.inventory_movement
  for each row execute function app.apply_inventory_movement();

-- ledger rows are immutable history
create or replace function app.forbid_change() returns trigger language plpgsql as $$
begin
  raise exception '% rows are append-only', tg_table_name using errcode = 'insufficient_privilege';
end $$;
create trigger trg_movement_immutable before update or delete on public.inventory_movement
  for each row execute function app.forbid_change();
create trigger trg_audit_immutable before update or delete on public.audit_log
  for each row execute function app.forbid_change();

-- the balance can only change through the ledger; new rows start empty
create or replace function app.guard_inventory_balance() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.quantity_on_hand <> 0 then
    raise exception 'inventory rows are created empty; record a receipt movement instead'
      using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and new.quantity_on_hand <> old.quantity_on_hand
     and coalesce(current_setting('app.via_ledger', true), 'off') <> 'on' then
    raise exception 'quantity_on_hand is maintained by inventory_movement; direct updates are not allowed'
      using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and (new.warehouse_id <> old.warehouse_id or new.finished_lot_id <> old.finished_lot_id) then
    raise exception 'inventory location/lot are immutable' using errcode = 'check_violation';
  end if;
  new.updated_at := case when tg_op = 'UPDATE' and new.status <> old.status then now() else new.updated_at end;
  return new;
end $$;

create trigger trg_guard_inventory before insert or update on public.inventory
  for each row execute function app.guard_inventory_balance();

-- =============================================================================
-- T3. Ingredient consumption guard (BATCH_INPUT)
-- =============================================================================
create or replace function app.guard_batch_input() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_lot      public.ingredient_lot%rowtype;
  v_batch    public.production_batch%rowtype;
  v_consumed numeric;
begin
  select * into v_lot from public.ingredient_lot where id = new.ingredient_lot_id for update;  -- serialise consumers
  select * into v_batch from public.production_batch where id = new.batch_id;

  if v_lot.status <> 'accepted' then
    raise exception 'ingredient lot % is % and cannot be consumed', v_lot.lot_code, v_lot.status
      using errcode = 'check_violation';
  end if;
  if v_lot.factory_id <> v_batch.factory_id then
    raise exception 'ingredient lot % was received at a different factory than batch %', v_lot.lot_code, v_batch.batch_code
      using errcode = 'check_violation';
  end if;
  if v_lot.expiry_date < v_batch.started_at::date then
    raise exception 'ingredient lot % expired on %', v_lot.lot_code, v_lot.expiry_date using errcode = 'check_violation';
  end if;
  if v_lot.received_date > v_batch.started_at::date then
    raise exception 'ingredient lot % was not yet received when batch % started', v_lot.lot_code, v_batch.batch_code
      using errcode = 'check_violation';
  end if;

  select coalesce(sum(quantity_used), 0) into v_consumed
    from public.batch_input
   where ingredient_lot_id = new.ingredient_lot_id
     and not (tg_op = 'UPDATE' and batch_id = old.batch_id and ingredient_lot_id = old.ingredient_lot_id);

  if v_consumed + new.quantity_used > v_lot.quantity_received then
    raise exception 'ingredient lot % has only % remaining (requested %)',
      v_lot.lot_code, v_lot.quantity_received - v_consumed, new.quantity_used
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger trg_guard_batch_input before insert or update on public.batch_input
  for each row execute function app.guard_batch_input();

-- =============================================================================
-- T4. Quality test: derive result from limits, then put failing subject on hold
-- =============================================================================
create or replace function app.derive_test_result() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.measured_value is not null and (new.lower_limit is not null or new.upper_limit is not null) then
    new.result := case
      when (new.lower_limit is not null and new.measured_value < new.lower_limit)
        or (new.upper_limit is not null and new.measured_value > new.upper_limit) then 'fail'
      else 'pass' end::public.test_result;
  end if;
  new.recorded_by := coalesce(new.recorded_by, auth.uid());
  return new;
end $$;

create trigger trg_quality_result before insert or update on public.quality_test
  for each row execute function app.derive_test_result();

create or replace function app.hold_on_failed_test() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.result = 'fail' and (tg_op = 'INSERT' or old.result is distinct from 'fail') then
    if new.ingredient_lot_id is not null then
      update public.ingredient_lot set status = 'quarantined'
       where id = new.ingredient_lot_id and status in ('pending','accepted');
    else
      update public.finished_lot set status = 'on_hold'
       where id = new.finished_lot_id and status = 'released';
      update public.inventory set status = 'hold'
       where finished_lot_id = new.finished_lot_id and status = 'available';
    end if;
  end if;
  return new;
end $$;

create trigger trg_quality_hold after insert or update of result on public.quality_test
  for each row execute function app.hold_on_failed_test();

-- =============================================================================
-- T5. Recall: affected lot → recalled + its warehouse stock quarantined
--     (cold-chain recalls scope only the shipped units, so warehouse stock is untouched)
-- =============================================================================
create or replace function app.quarantine_recalled_lot() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_shipment uuid;
begin
  select source_shipment_id into v_shipment from public.recall where id = new.recall_id;
  if v_shipment is null then
    update public.finished_lot set status = 'recalled' where id = new.finished_lot_id and status <> 'recalled';
    update public.inventory    set status = 'quarantined'
     where finished_lot_id = new.finished_lot_id and status <> 'quarantined';
    -- warehouse stock is now under control → counts towards recovery
    new.units_recovered := greatest(new.units_recovered, least(new.units_at_recall,
      (select coalesce(sum(quantity_on_hand), 0) from public.inventory where finished_lot_id = new.finished_lot_id)));
  end if;
  new.action_status := case when new.units_recovered >= new.units_at_recall then 'recovered'
                            when v_shipment is null then 'quarantined' else 'pending' end;
  return new;
end $$;

create trigger trg_recall_lot_quarantine before insert on public.recall_lot
  for each row execute function app.quarantine_recalled_lot();

create or replace function app.recall_lot_progress() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.units_recovered >= new.units_at_recall then new.action_status := 'recovered'; end if;
  return new;
end $$;
create trigger trg_recall_lot_progress before update of units_recovered on public.recall_lot
  for each row execute function app.recall_lot_progress();

-- =============================================================================
-- T6. Shipment items are frozen once a shipment has left
-- =============================================================================
create or replace function app.guard_shipment_items() returns trigger
language plpgsql set search_path = '' as $$
declare v_status public.shipment_status;
begin
  if current_setting('app.seeding', true) = 'on' then return coalesce(new, old); end if;
  select status into v_status from public.shipment where id = coalesce(new.shipment_id, old.shipment_id);
  if v_status is distinct from 'planned' then
    raise exception 'items of a % shipment cannot be changed', v_status using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end $$;
create trigger trg_guard_shipment_items before insert or update or delete on public.shipment_item
  for each row execute function app.guard_shipment_items();

-- =============================================================================
-- T7. Profile: created on sign-up with least privilege; role/org changes are admin-only
-- =============================================================================
create or replace function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profile (id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)), 'retailer')
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function app.handle_new_user();

create or replace function app.guard_profile_privileges() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and not app.is_admin()
     and (new.role <> old.role or new.supplier_id is distinct from old.supplier_id
          or new.factory_id is distinct from old.factory_id or new.warehouse_id is distinct from old.warehouse_id
          or new.retailer_id is distinct from old.retailer_id) then
    raise exception 'only a super admin can change roles or organisation links' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
create trigger trg_guard_profile before update on public.profile
  for each row execute function app.guard_profile_privileges();
