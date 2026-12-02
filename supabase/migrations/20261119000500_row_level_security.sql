-- =============================================================================
-- FoodTrace — 0500 Row Level Security
-- RLS is the security boundary. The anon role gets no table access at all;
-- the public site uses verify_product / public_stats / public_network only.
-- Role helpers live in the private `app` schema (see 0200).
-- =============================================================================

do $$
declare t text;
begin
  foreach t in array array['farm','supplier','ingredient','ingredient_lot','factory','product',
    'production_batch','batch_input','finished_lot','quality_test','warehouse','inventory',
    'inventory_movement','retailer','shipment','shipment_item','temperature_reading','recall',
    'recall_lot','profile','audit_log']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

revoke all on all sequences in schema public from anon;

-- privileges mirror Supabase defaults for signed-in users; RLS below decides which rows
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on all tables in schema public from anon;      -- includes the views

-- ---------- master data: every signed-in user reads, only admins write -------
do $$
declare t text;
begin
  foreach t in array array['farm','supplier','ingredient','factory','product','warehouse','retailer']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (app.is_admin())', t || '_admin_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (app.is_admin()) with check (app.is_admin())', t || '_admin_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (app.is_admin())', t || '_admin_delete', t);
  end loop;
end $$;

-- ---------- ingredient lots ---------------------------------------------------
create policy ingredient_lot_read on public.ingredient_lot for select to authenticated using (
  app.has_role('super_admin','quality_inspector')
  or (app.has_role('manufacturer') and factory_id = app.my_factory_id())
  or (app.has_role('supplier') and supplier_id = app.my_supplier_id()));
create policy ingredient_lot_insert on public.ingredient_lot for insert to authenticated with check (
  app.is_admin()
  or (app.has_role('supplier') and supplier_id = app.my_supplier_id() and status = 'pending'));
create policy ingredient_lot_update on public.ingredient_lot for update to authenticated
  using (app.has_role('super_admin','quality_inspector') or (app.has_role('manufacturer') and factory_id = app.my_factory_id()))
  with check (app.has_role('super_admin','quality_inspector') or (app.has_role('manufacturer') and factory_id = app.my_factory_id()));
create policy ingredient_lot_delete on public.ingredient_lot for delete to authenticated using (app.is_admin());

-- ---------- production batches & inputs --------------------------------------
create policy batch_read on public.production_batch for select to authenticated using (
  app.has_role('super_admin','quality_inspector','warehouse_manager')
  or (app.has_role('manufacturer') and factory_id = app.my_factory_id())
  or (app.has_role('supplier') and app.batch_uses_supplier(id, app.my_supplier_id())));
create policy batch_write on public.production_batch for insert to authenticated with check (
  app.is_admin() or (app.has_role('manufacturer') and factory_id = app.my_factory_id()));
create policy batch_update on public.production_batch for update to authenticated
  using (app.is_admin() or (app.has_role('manufacturer') and factory_id = app.my_factory_id()))
  with check (app.is_admin() or (app.has_role('manufacturer') and factory_id = app.my_factory_id()));
create policy batch_delete on public.production_batch for delete to authenticated using (app.is_admin());

create policy batch_input_read on public.batch_input for select to authenticated using (
  exists (select 1 from public.production_batch pb where pb.id = batch_id));      -- inherits batch visibility
create policy batch_input_write on public.batch_input for insert to authenticated with check (
  app.is_admin() or (app.has_role('manufacturer') and exists (
    select 1 from public.production_batch pb where pb.id = batch_id and pb.factory_id = app.my_factory_id())));
create policy batch_input_delete on public.batch_input for delete to authenticated using (app.is_admin());

-- ---------- finished lots -------------------------------------------------------
create policy finished_lot_read on public.finished_lot for select to authenticated using (
  app.has_role('super_admin','quality_inspector','warehouse_manager')
  or (app.has_role('manufacturer') and exists (select 1 from public.production_batch pb
        where pb.id = batch_id and pb.factory_id = app.my_factory_id()))
  or (app.has_role('supplier') and app.lot_uses_supplier(id, app.my_supplier_id()))
  or (app.has_role('retailer') and app.lot_shipped_to_retailer(id, app.my_retailer_id())));
create policy finished_lot_insert on public.finished_lot for insert to authenticated with check (
  app.is_admin() or (app.has_role('manufacturer') and exists (select 1 from public.production_batch pb
        where pb.id = batch_id and pb.factory_id = app.my_factory_id())));
create policy finished_lot_update on public.finished_lot for update to authenticated
  using (app.has_role('super_admin','quality_inspector'))
  with check (app.has_role('super_admin','quality_inspector'));
create policy finished_lot_delete on public.finished_lot for delete to authenticated using (app.is_admin());

-- ---------- quality tests ---------------------------------------------------------
create policy quality_test_read on public.quality_test for select to authenticated using (
  app.has_role('super_admin','quality_inspector','manufacturer','warehouse_manager')
  or (app.has_role('supplier') and exists (select 1 from public.ingredient_lot il
        where il.id = ingredient_lot_id and il.supplier_id = app.my_supplier_id())));
create policy quality_test_insert on public.quality_test for insert to authenticated
  with check (app.has_role('super_admin','quality_inspector'));
create policy quality_test_update on public.quality_test for update to authenticated
  using (app.has_role('super_admin','quality_inspector')) with check (app.has_role('super_admin','quality_inspector'));
create policy quality_test_delete on public.quality_test for delete to authenticated using (app.is_admin());

-- ---------- inventory & ledger ---------------------------------------------------
create policy inventory_read on public.inventory for select to authenticated using (
  app.has_role('super_admin','quality_inspector','manufacturer')
  or (app.has_role('warehouse_manager') and warehouse_id = app.my_warehouse_id()));
create policy inventory_insert on public.inventory for insert to authenticated with check (
  app.has_role('super_admin','manufacturer')
  or (app.has_role('warehouse_manager') and warehouse_id = app.my_warehouse_id()));
create policy inventory_update on public.inventory for update to authenticated
  using (app.has_role('super_admin','quality_inspector') or (app.has_role('warehouse_manager') and warehouse_id = app.my_warehouse_id()))
  with check (app.has_role('super_admin','quality_inspector') or (app.has_role('warehouse_manager') and warehouse_id = app.my_warehouse_id()));

create policy movement_read on public.inventory_movement for select to authenticated using (
  exists (select 1 from public.inventory i where i.id = inventory_id));               -- inherits inventory visibility
create policy movement_insert on public.inventory_movement for insert to authenticated with check (
  app.is_admin()
  or (app.has_role('manufacturer') and movement_type = 'receipt')
  or (app.has_role('warehouse_manager') and (
        exists (select 1 from public.inventory i where i.id = inventory_id and i.warehouse_id = app.my_warehouse_id())
        -- the receiving side of a transfer initiated by the source warehouse manager
        or movement_type = 'transfer_in')));

-- ---------- shipments ----------------------------------------------------------
create policy shipment_read on public.shipment for select to authenticated using (
  app.has_role('super_admin','quality_inspector','manufacturer')
  or (app.has_role('warehouse_manager') and origin_warehouse_id = app.my_warehouse_id())
  or (app.has_role('retailer') and retailer_id = app.my_retailer_id()));
create policy shipment_insert on public.shipment for insert to authenticated with check (
  app.is_admin() or (app.has_role('warehouse_manager') and origin_warehouse_id = app.my_warehouse_id()));
create policy shipment_update on public.shipment for update to authenticated
  using (app.is_admin() or (app.has_role('warehouse_manager') and origin_warehouse_id = app.my_warehouse_id()))
  with check (app.is_admin() or (app.has_role('warehouse_manager') and origin_warehouse_id = app.my_warehouse_id()));
create policy shipment_delete on public.shipment for delete to authenticated using (app.is_admin() and status = 'planned');

create policy shipment_item_read on public.shipment_item for select to authenticated using (
  exists (select 1 from public.shipment s where s.id = shipment_id));
create policy shipment_item_write on public.shipment_item for all to authenticated
  using (app.is_admin() or exists (select 1 from public.shipment s where s.id = shipment_id
         and app.has_role('warehouse_manager') and s.origin_warehouse_id = app.my_warehouse_id()))
  with check (app.is_admin() or exists (select 1 from public.shipment s where s.id = shipment_id
         and app.has_role('warehouse_manager') and s.origin_warehouse_id = app.my_warehouse_id()));

create policy temperature_read on public.temperature_reading for select to authenticated using (
  exists (select 1 from public.shipment s where s.id = shipment_id));
create policy temperature_insert on public.temperature_reading for insert to authenticated with check (
  app.is_admin() or exists (select 1 from public.shipment s where s.id = shipment_id
         and app.has_role('warehouse_manager') and s.origin_warehouse_id = app.my_warehouse_id()));

-- ---------- recalls -------------------------------------------------------------
-- recall notices are safety information: every signed-in user may read them
create policy recall_read on public.recall for select to authenticated using (true);
create policy recall_insert on public.recall for insert to authenticated with check (app.has_role('super_admin','quality_inspector'));
create policy recall_update on public.recall for update to authenticated
  using (app.has_role('super_admin','quality_inspector')) with check (app.has_role('super_admin','quality_inspector'));
create policy recall_delete on public.recall for delete to authenticated using (app.is_admin() and is_simulation);

create policy recall_lot_read on public.recall_lot for select to authenticated using (true);
create policy recall_lot_write on public.recall_lot for all to authenticated
  using (app.has_role('super_admin','quality_inspector')) with check (app.has_role('super_admin','quality_inspector'));

-- ---------- profiles & audit ------------------------------------------------------
create policy profile_self_read on public.profile for select to authenticated using (id = auth.uid() or app.is_admin());
create policy profile_self_update on public.profile for update to authenticated
  using (id = auth.uid() or app.is_admin()) with check (id = auth.uid() or app.is_admin());
create policy profile_admin_delete on public.profile for delete to authenticated using (app.is_admin());

create policy audit_admin_read on public.audit_log for select to authenticated using (app.is_admin());

-- ---------- Storage: product imagery is public; reports are private to staff ------
insert into storage.buckets (id, name, public) values ('product-media', 'product-media', true) on conflict do nothing;
insert into storage.buckets (id, name, public) values ('reports', 'reports', false) on conflict do nothing;

create policy "product media admin write" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-media' and app.is_admin());
create policy "product media public read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'product-media');
create policy "reports staff read" on storage.objects for select to authenticated
  using (bucket_id = 'reports' and app.has_role('super_admin','quality_inspector'));
create policy "reports staff write" on storage.objects for insert to authenticated
  with check (bucket_id = 'reports' and app.has_role('super_admin','quality_inspector'));
