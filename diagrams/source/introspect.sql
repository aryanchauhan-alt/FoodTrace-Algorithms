-- Read-only catalog introspection of the hosted FoodTrace schema (public).
with cols as (
  select c.table_name, c.column_name, c.ordinal_position, c.data_type, c.udt_name, c.is_nullable
  from information_schema.columns c
  join information_schema.tables t on t.table_name = c.table_name and t.table_schema = c.table_schema
  where c.table_schema = 'public' and t.table_type = 'BASE TABLE'),
pk as (
  select kcu.table_name, kcu.column_name from information_schema.table_constraints tc
  join information_schema.key_column_usage kcu on kcu.constraint_name = tc.constraint_name and kcu.table_schema = tc.table_schema
  where tc.table_schema = 'public' and tc.constraint_type = 'PRIMARY KEY'),
fk as (
  select cl.relname as table_name, a.attname as column_name, fcl.relname as ref_table, fa.attname as ref_column, fns.nspname as ref_schema
  from pg_constraint co
  join pg_class cl on cl.oid = co.conrelid join pg_namespace ns on ns.oid = cl.relnamespace
  join pg_class fcl on fcl.oid = co.confrelid join pg_namespace fns on fns.oid = fcl.relnamespace
  cross join lateral unnest(co.conkey, co.confkey) as k(attnum, fattnum)
  join pg_attribute a on a.attrelid = co.conrelid and a.attnum = k.attnum
  join pg_attribute fa on fa.attrelid = co.confrelid and fa.attnum = k.fattnum
  where co.contype = 'f' and ns.nspname = 'public'),
uq as (
  select cl.relname as table_name, a.attname as column_name
  from pg_constraint co join pg_class cl on cl.oid = co.conrelid join pg_namespace ns on ns.oid = cl.relnamespace
  cross join lateral unnest(co.conkey) k(attnum) join pg_attribute a on a.attrelid = co.conrelid and a.attnum = k.attnum
  where co.contype = 'u' and ns.nspname = 'public' and array_length(co.conkey, 1) = 1)
select json_agg(json_build_object(
  'table', c.table_name, 'column', c.column_name, 'pos', c.ordinal_position,
  'type', case when c.data_type = 'USER-DEFINED' then c.udt_name else c.data_type end,
  'nullable', c.is_nullable = 'YES',
  'pk', exists (select 1 from pk where pk.table_name = c.table_name and pk.column_name = c.column_name),
  'unique', exists (select 1 from uq where uq.table_name = c.table_name and uq.column_name = c.column_name),
  'fk', (select json_build_object('table', fk.ref_table, 'column', fk.ref_column, 'schema', fk.ref_schema)
           from fk where fk.table_name = c.table_name and fk.column_name = c.column_name limit 1)
) order by c.table_name, c.ordinal_position)
from cols c;
