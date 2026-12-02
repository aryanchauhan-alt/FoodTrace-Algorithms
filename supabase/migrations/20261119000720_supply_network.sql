-- =============================================================================
-- FoodTrace — 0720 supply network for the 3D farm-to-fork world
-- supply_network():        SECURITY INVOKER (caller's RLS applies) — nodes + aggregated flows with volumes
-- public_supply_network(): SECURITY DEFINER for anon — node names/locations + which links exist (no volumes)
-- Read-only; adds no tables and changes no data.
-- =============================================================================

create or replace function public.supply_network() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'nodes', (
      select coalesce(jsonb_agg(n order by n->>'kind', n->>'code'), '[]') from (
        select jsonb_build_object('id', f.id, 'kind', 'farm', 'code', f.farm_code, 'name', f.name, 'place', f.district,
                                  'lat', f.latitude, 'lng', f.longitude, 'tag', f.certification) n from public.farm f
        union all
        select jsonb_build_object('id', s.id, 'kind', 'supplier', 'code', s.supplier_code, 'name', s.name, 'place', s.city,
                                  'tag', s.status) from public.supplier s
        union all
        select jsonb_build_object('id', fa.id, 'kind', 'factory', 'code', fa.factory_code, 'name', fa.name, 'place', fa.city,
                                  'tag', fa.daily_capacity_units::text) from public.factory fa
        union all
        select jsonb_build_object('id', w.id, 'kind', 'warehouse', 'code', w.warehouse_code, 'name', w.name, 'place', w.city,
                                  'tag', w.storage_type) from public.warehouse w
        union all
        select jsonb_build_object('id', r.id, 'kind', 'retailer', 'code', r.retailer_code, 'name', r.name, 'place', r.city,
                                  'tag', r.retailer_type) from public.retailer r
      ) x),
    'flows', (
      select coalesce(jsonb_agg(e), '[]') from (
        select jsonb_build_object('from', il.farm_id, 'to', il.supplier_id, 'stage', 'harvest',
                                  'count', count(*), 'volume', sum(il.quantity_received)) e
          from public.ingredient_lot il group by il.farm_id, il.supplier_id
        union all
        select jsonb_build_object('from', il.supplier_id, 'to', il.factory_id, 'stage', 'supply',
                                  'count', count(*), 'volume', sum(il.quantity_received))
          from public.ingredient_lot il group by il.supplier_id, il.factory_id
        union all
        select jsonb_build_object('from', pb.factory_id, 'to', i.warehouse_id, 'stage', 'storage',
                                  'count', count(distinct fl.id), 'volume', sum(fl.quantity_units))
          from public.inventory i join public.finished_lot fl on fl.id = i.finished_lot_id
          join public.production_batch pb on pb.id = fl.batch_id
         group by pb.factory_id, i.warehouse_id
        union all
        select jsonb_build_object('from', s.origin_warehouse_id, 'to', s.retailer_id, 'stage', 'distribution',
                                  'count', count(*), 'volume', coalesce(sum((select sum(si.quantity_units)
                                     from public.shipment_item si where si.shipment_id = s.id)), 0))
          from public.shipment s where s.status <> 'cancelled' group by s.origin_warehouse_id, s.retailer_id
      ) y)
  )
$$;

create or replace function public.public_supply_network() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'nodes', (select jsonb_agg(jsonb_build_object('id', n->>'id', 'kind', n->>'kind', 'name', n->>'name', 'place', n->>'place',
                                                  'lat', n->'lat', 'lng', n->'lng'))
                from jsonb_array_elements(public.supply_network() -> 'nodes') n),
    'flows', (select jsonb_agg(jsonb_build_object('from', e->>'from', 'to', e->>'to', 'stage', e->>'stage'))
                from jsonb_array_elements(public.supply_network() -> 'flows') e))
$$;

revoke execute on function public.supply_network(), public.public_supply_network() from public, anon;
grant execute on function public.supply_network() to authenticated;
grant execute on function public.public_supply_network() to anon, authenticated;
