-- =============================================================================
-- FoodTrace — 0740 predictive risk scoring (machine learning in SQL)
-- A categorical naive Bayes classifier, trained at query time on every ingredient lot that has completed
-- lab tests, predicts the probability that a lot fails its test. Functions only — no schema change.
--   features: supplier, ingredient category, late delivery (received > promised), quantity shortfall (> 2 %)
--   label:    the lot has at least one failed quality test
--   smoothing: Laplace (+1) per feature value
-- SECURITY INVOKER: callers only score and learn from lots their RLS lets them see.
-- =============================================================================

create or replace function public.lot_risk_scores()
returns table (lot_id uuid, lot_code text, ingredient text, supplier text, supplier_id uuid, status public.ingredient_lot_status,
               received_date date, p_fail numeric, risk_band text, factors jsonb)
language sql stable set search_path = '' as $$
  with lots as (
    select il.id, il.lot_code, i.name ingredient, i.category::text cat, s.name supplier, s.id supplier_id, il.status, il.received_date,
           case when il.received_date is null then null when il.received_date > il.promised_date then 'late' else 'on_time' end late,
           case when il.received_date is null then null
                when il.quantity_ordered > 0 and (il.quantity_ordered - il.quantity_received) / il.quantity_ordered > 0.02 then 'short' else 'full' end qty,
           exists (select 1 from public.quality_test q where q.ingredient_lot_id = il.id and q.result <> 'pending') tested,
           exists (select 1 from public.quality_test q where q.ingredient_lot_id = il.id and q.result = 'fail') failed
      from public.ingredient_lot il
      join public.ingredient i on i.id = il.ingredient_id
      join public.supplier s on s.id = il.supplier_id),
  train as (select * from lots where tested),
  prior as (select count(*) filter (where failed)::numeric + 1 nf, count(*) filter (where not failed)::numeric + 1 nok from train),
  -- per-feature conditional counts: (feature, value) -> fail count, ok count, and number of distinct values for smoothing
  cond as (
    select f, v, count(*) filter (where failed)::numeric cf, count(*) filter (where not failed)::numeric cok,
           count(*) over (partition by f) k
      from train, lateral (values ('supplier', supplier_id::text), ('category', cat), ('late', late), ('qty', qty)) x(f, v)
     where v is not null
     group by f, v),
  feats as (
    select l.*, x.f, x.v,
           ln((coalesce(c.cf, 0) + 1) / (p.nf + coalesce(c.k, 1))) lf,
           ln((coalesce(c.cok, 0) + 1) / (p.nok + coalesce(c.k, 1))) lok
      from lots l cross join prior p
      cross join lateral (values ('supplier', l.supplier_id::text), ('category', l.cat), ('late', l.late), ('qty', l.qty)) x(f, v)
      left join cond c on c.f = x.f and c.v = x.v
     where x.v is not null),
  scored as (
    select f.id, min(f.lot_code) lot_code, min(f.ingredient) ingredient, min(f.supplier) supplier, (array_agg(f.supplier_id))[1] supplier_id,
           (array_agg(f.status))[1] status, min(f.received_date) received_date,
           ln(min(p.nf) / (min(p.nf) + min(p.nok))) + sum(f.lf) log_fail,
           ln(min(p.nok) / (min(p.nf) + min(p.nok))) + sum(f.lok) log_ok,
           jsonb_agg(jsonb_build_object('feature', f.f, 'value', case f.f when 'supplier' then f.supplier else f.v end,
                                        'weight', round((f.lf - f.lok)::numeric, 3)) order by f.lf - f.lok desc) factors
      from feats f cross join prior p
     group by f.id)
  select id, lot_code, ingredient, supplier, supplier_id, status, received_date,
         round((1 / (1 + exp(log_ok - log_fail)))::numeric, 4) p_fail,
         case when 1 / (1 + exp(log_ok - log_fail)) >= 0.25 then 'high'
              when 1 / (1 + exp(log_ok - log_fail)) >= 0.08 then 'medium' else 'low' end,
         factors
    from scored
$$;

-- Model quality on the training data: base rate vs. failure rate among the lots the model ranks riskiest.
create or replace function public.risk_model_stats() returns jsonb
language sql stable set search_path = '' as $$
  with s as (
    select r.p_fail, exists (select 1 from public.quality_test q where q.ingredient_lot_id = r.lot_id and q.result = 'fail') failed,
           exists (select 1 from public.quality_test q where q.ingredient_lot_id = r.lot_id and q.result <> 'pending') tested
      from public.lot_risk_scores() r),
  t as (select *, ntile(10) over (order by p_fail desc) decile from s where tested)
  select jsonb_build_object(
    'trained_on', (select count(*) from t),
    'failures', (select count(*) filter (where failed) from t),
    'base_rate', round((select avg(failed::int) from t)::numeric, 4),
    'top_decile_rate', round((select avg(failed::int) from t where decile = 1)::numeric, 4),
    'lift', round(((select avg(failed::int) from t where decile = 1) / nullif((select avg(failed::int) from t), 0))::numeric, 2),
    'captured_in_top_decile', round(((select count(*) filter (where failed) from t where decile = 1)::numeric
                                     / nullif((select count(*) filter (where failed) from t), 0)), 4))
$$;

-- Supplier-level risk for the 3D heat layer: mean predicted failure probability of each supplier's lots.
create or replace function public.supplier_risk() returns table (supplier_id uuid, supplier text, mean_p_fail numeric, lots bigint)
language sql stable set search_path = '' as $$
  select supplier_id, min(supplier), round(avg(p_fail), 4), count(*) from public.lot_risk_scores() group by supplier_id
$$;

revoke execute on function public.lot_risk_scores(), public.risk_model_stats(), public.supplier_risk() from public, anon;
grant execute on function public.lot_risk_scores(), public.risk_model_stats(), public.supplier_risk() to authenticated;
