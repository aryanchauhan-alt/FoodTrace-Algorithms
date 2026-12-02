# EXPLAIN ANALYZE evidence

Captured 2026-11-19 on PostgreSQL 17.6 against the seeded demo database
(321 ingredient lots, 279 finished lots, 535 shipments, 1409 ledger rows).
Plans captured with `EXPLAIN (ANALYZE)` through psql. At demo scale the planner may legitimately prefer sequential scans on tiny tables;
the queries below are the hot paths whose indexes matter as data grows.

## Forward trace step: batches that consumed an ingredient lot (batch_input_lot_idx)

```sql
select bi.batch_id, bi.quantity_used from batch_input bi where bi.ingredient_lot_id = (select id from ingredient_lot where lot_code = 'IL-2026-0144');
```

```
Bitmap Heap Scan on batch_input bi  (cost=12.60..21.41 rows=4 width=22) (actual time=0.018..0.021 rows=8 loops=1)
  Recheck Cond: (ingredient_lot_id = (InitPlan 1).col1)
  Heap Blocks: exact=2
  InitPlan 1
    ->  Index Scan using ingredient_lot_lot_code_key on ingredient_lot  (cost=0.27..8.29 rows=1 width=16) (actual time=0.008..0.008 rows=1 loops=1)
          Index Cond: (lot_code = 'IL-2026-0144'::text)
  ->  Bitmap Index Scan on batch_input_lot_idx  (cost=0.00..4.31 rows=4 width=0) (actual time=0.015..0.015 rows=8 loops=1)
        Index Cond: (ingredient_lot_id = (InitPlan 1).col1)
Planning Time: 0.427 ms
Execution Time: 0.050 ms
```

## Forward trace: lot → batches → finished lots → shipments → retailers

```sql
select r.name, s.shipment_code, si.quantity_units from batch_input bi join finished_lot fl on fl.batch_id = bi.batch_id join shipment_item si on si.finished_lot_id = fl.id join shipment s on s.id = si.shipment_id join retailer r on r.id = s.retailer_id where bi.ingredient_lot_id = (select id from ingredient_lot where lot_code = 'IL-2026-0144');
```

```
Hash Join  (cost=23.24..42.81 rows=22 width=37) (actual time=0.049..0.079 rows=33 loops=1)
  Hash Cond: (s.retailer_id = r.id)
  InitPlan 1
    ->  Index Scan using ingredient_lot_lot_code_key on ingredient_lot  (cost=0.27..8.29 rows=1 width=16) (actual time=0.005..0.006 rows=1 loops=1)
          Index Cond: (lot_code = 'IL-2026-0144'::text)
  ->  Nested Loop  (cost=13.72..33.21 rows=22 width=33) (actual time=0.041..0.069 rows=33 loops=1)
        ->  Nested Loop  (cost=13.45..25.24 rows=22 width=20) (actual time=0.038..0.050 rows=33 loops=1)
              ->  Hash Join  (cost=13.17..21.71 rows=6 width=16) (actual time=0.033..0.037 rows=12 loops=1)
                    Hash Cond: (fl.batch_id = bi.batch_id)
                    ->  Seq Scan on finished_lot fl  (cost=0.00..7.79 rows=279 width=32) (actual time=0.001..0.011 rows=279 loops=1)
                    ->  Hash  (cost=13.12..13.12 rows=4 width=16) (actual time=0.016..0.017 rows=8 loops=1)
                          Buckets: 1024  Batches: 1  Memory Usage: 9kB
                          ->  Bitmap Heap Scan on batch_input bi  (cost=4.31..13.12 rows=4 width=16) (actual time=0.013..0.016 rows=8 loops=1)
                                Recheck Cond: (ingredient_lot_id = (InitPlan 1).col1)
                                Heap Blocks: exact=2
                                ->  Bitmap Index Scan on batch_input_lot_idx  (cost=0.00..4.31 rows=4 width=0) (actual time=0.010..0.010 rows=8 loops=1)
                                      Index Cond: (ingredient_lot_id = (InitPlan 1).col1)
              ->  Index Scan using shipment_item_lot_idx on shipment_item si  (cost=0.28..0.55 rows=4 width=36) (actual time=0.001..0.001 rows=3 loops=12)
                    Index Cond: (finished_lot_id = fl.id)
        ->  Index Scan using shipment_pkey on shipment s  (cost=0.28..0.36 rows=1 width=45) (actual time=0.000..0.000 rows=1 loops=33)
              Index Cond: (id = si.shipment_id)
  ->  Hash  (cost=1.10..1.10 rows=10 width=36) (actual time=0.005..0.005 rows=10 loops=1)
        Buckets: 1024  Batches: 1  Memory Usage: 9kB
        ->  Seq Scan on retailer r  (cost=0.00..1.10 rows=10 width=36) (actual time=0.002..0.003 rows=10 loops=1)
Planning Time: 1.172 ms
Execution Time: 0.117 ms
```

## Backward trace: finished lot → inputs → suppliers & farms

```sql
select i.name, s.name, f.name from finished_lot fl join batch_input bi on bi.batch_id = fl.batch_id join ingredient_lot il on il.id = bi.ingredient_lot_id join ingredient i on i.id = il.ingredient_id join supplier s on s.id = il.supplier_id join farm f on f.id = il.farm_id where fl.lot_code = 'FL-2026-0200';
```

```
Nested Loop  (cost=5.15..27.02 rows=5 width=59) (actual time=0.021..0.029 rows=6 loops=1)
  ->  Nested Loop  (cost=5.01..26.06 rows=5 width=56) (actual time=0.019..0.026 rows=6 loops=1)
        ->  Nested Loop  (cost=4.88..25.16 rows=5 width=46) (actual time=0.017..0.022 rows=6 loops=1)
              ->  Nested Loop  (cost=4.74..24.20 rows=5 width=48) (actual time=0.015..0.018 rows=6 loops=1)
                    ->  Nested Loop  (cost=4.47..22.51 rows=5 width=16) (actual time=0.010..0.011 rows=6 loops=1)
                          ->  Index Scan using finished_lot_lot_code_key on finished_lot fl  (cost=0.15..8.17 rows=1 width=16) (actual time=0.004..0.005 rows=1 loops=1)
                                Index Cond: (lot_code = 'FL-2026-0200'::text)
                          ->  Bitmap Heap Scan on batch_input bi  (cost=4.32..14.29 rows=6 width=32) (actual time=0.005..0.005 rows=6 loops=1)
                                Recheck Cond: (batch_id = fl.batch_id)
                                Heap Blocks: exact=1
                                ->  Bitmap Index Scan on batch_input_pkey  (cost=0.00..4.32 rows=6 width=0) (actual time=0.002..0.002 rows=6 loops=1)
                                      Index Cond: (batch_id = fl.batch_id)
                    ->  Index Scan using ingredient_lot_pkey on ingredient_lot il  (cost=0.27..0.34 rows=1 width=64) (actual time=0.001..0.001 rows=1 loops=6)
                          Index Cond: (id = bi.ingredient_lot_id)
              ->  Index Scan using ingredient_pkey on ingredient i  (cost=0.14..0.19 rows=1 width=30) (actual time=0.001..0.001 rows=1 loops=6)
                    Index Cond: (id = il.ingredient_id)
        ->  Index Scan using supplier_pkey on supplier s  (cost=0.13..0.19 rows=1 width=42) (actual time=0.000..0.000 rows=1 loops=6)
              Index Cond: (id = il.supplier_id)
  ->  Index Scan using farm_pkey on farm f  (cost=0.14..0.19 rows=1 width=35) (actual time=0.000..0.000 rows=1 loops=6)
        Index Cond: (id = il.farm_id)
Planning Time: 1.216 ms
Execution Time: 0.068 ms
```

## Warehouse stock lookup by (warehouse, lot) — unique index

```sql
select quantity_on_hand, status from inventory where warehouse_id = (select id from warehouse where warehouse_code='WH-001') and finished_lot_id = (select id from finished_lot where lot_code='FL-2026-0200');
```

```
Index Scan using inventory_lot_idx on inventory  (cost=9.50..17.52 rows=1 width=8) (actual time=0.020..0.021 rows=1 loops=1)
  Index Cond: (finished_lot_id = (InitPlan 2).col1)
  Filter: (warehouse_id = (InitPlan 1).col1)
  InitPlan 1
    ->  Seq Scan on warehouse  (cost=0.00..1.06 rows=1 width=16) (actual time=0.003..0.003 rows=1 loops=1)
          Filter: (warehouse_code = 'WH-001'::text)
          Rows Removed by Filter: 4
  InitPlan 2
    ->  Index Scan using finished_lot_lot_code_key on finished_lot  (cost=0.15..8.17 rows=1 width=16) (actual time=0.005..0.005 rows=1 loops=1)
          Index Cond: (lot_code = 'FL-2026-0200'::text)
Planning Time: 0.519 ms
Execution Time: 0.045 ms
```

## Shipments containing a lot (shipment_item_lot_idx)

```sql
select shipment_id, quantity_units from shipment_item where finished_lot_id = (select id from finished_lot where lot_code = 'FL-2026-0200');
```

```
Bitmap Heap Scan on shipment_item  (cost=12.47..20.52 rows=4 width=20) (actual time=0.013..0.014 rows=5 loops=1)
  Recheck Cond: (finished_lot_id = (InitPlan 1).col1)
  Heap Blocks: exact=1
  InitPlan 1
    ->  Index Scan using finished_lot_lot_code_key on finished_lot  (cost=0.15..8.17 rows=1 width=16) (actual time=0.004..0.004 rows=1 loops=1)
          Index Cond: (lot_code = 'FL-2026-0200'::text)
  ->  Bitmap Index Scan on shipment_item_lot_idx  (cost=0.00..4.31 rows=4 width=0) (actual time=0.009..0.009 rows=5 loops=1)
        Index Cond: (finished_lot_id = (InitPlan 1).col1)
Planning Time: 0.350 ms
Execution Time: 0.034 ms
```

## Expiry monitoring (finished_lot_expiry_idx)

```sql
select lot_code, expiry_date from finished_lot where expiry_date between current_date and current_date + 14;
```

```
Bitmap Heap Scan on finished_lot  (cost=4.22..9.62 rows=6 width=17) (actual time=0.006..0.008 rows=6 loops=1)
  Recheck Cond: ((expiry_date >= CURRENT_DATE) AND (expiry_date <= (CURRENT_DATE + 14)))
  Heap Blocks: exact=2
  ->  Bitmap Index Scan on finished_lot_expiry_idx  (cost=0.00..4.21 rows=6 width=0) (actual time=0.003..0.003 rows=6 loops=1)
        Index Cond: ((expiry_date >= CURRENT_DATE) AND (expiry_date <= (CURRENT_DATE + 14)))
Planning Time: 0.259 ms
Execution Time: 0.018 ms
```

## Open recalls by status (recall_status_idx)

```sql
select recall_code from recall where status in ('investigating','active') order by opened_at desc;
```

```
Sort  (cost=1.03..1.04 rows=2 width=21) (actual time=0.011..0.011 rows=1 loops=1)
  Sort Key: opened_at DESC
  Sort Method: quicksort  Memory: 25kB
  ->  Seq Scan on recall  (cost=0.00..1.02 rows=2 width=21) (actual time=0.004..0.004 rows=1 loops=1)
        Filter: (status = ANY ('{investigating,active}'::recall_status[]))
        Rows Removed by Filter: 1
Planning Time: 0.303 ms
Execution Time: 0.018 ms
```

## Failed quality tests, newest first (quality_test_result_date_idx)

```sql
select test_code, tested_at from quality_test where result = 'fail' order by tested_at desc limit 20;
```

```
Limit  (cost=20.90..20.95 rows=20 width=21) (actual time=0.030..0.031 rows=20 loops=1)
  ->  Sort  (cost=20.90..20.96 rows=22 width=21) (actual time=0.029..0.030 rows=20 loops=1)
        Sort Key: tested_at DESC
        Sort Method: quicksort  Memory: 26kB
        ->  Bitmap Heap Scan on quality_test  (cost=4.45..20.41 rows=22 width=21) (actual time=0.008..0.021 rows=22 loops=1)
              Recheck Cond: (result = 'fail'::test_result)
              Heap Blocks: exact=11
              ->  Bitmap Index Scan on quality_test_result_date_idx  (cost=0.00..4.44 rows=22 width=0) (actual time=0.004..0.004 rows=22 loops=1)
                    Index Cond: (result = 'fail'::test_result)
Planning Time: 0.249 ms
Execution Time: 0.042 ms
```

## Ledger history of one stock row (movement_inventory_idx)

```sql
select moved_at, movement_type, quantity_delta from inventory_movement where inventory_id = (select inventory_id from inventory_movement group by 1 order by count(*) desc limit 1) order by moved_at desc;
```

```
Sort  (cost=61.30..61.32 rows=5 width=16) (actual time=0.168..0.168 rows=9 loops=1)
  Sort Key: inventory_movement.moved_at DESC
  Sort Method: quicksort  Memory: 25kB
  InitPlan 1
    ->  Limit  (cost=44.56..44.56 rows=1 width=24) (actual time=0.155..0.155 rows=1 loops=1)
          ->  Sort  (cost=44.56..45.30 rows=295 width=24) (actual time=0.154..0.154 rows=1 loops=1)
                Sort Key: (count(*)) DESC
                Sort Method: top-N heapsort  Memory: 25kB
                ->  HashAggregate  (cost=40.14..43.09 rows=295 width=24) (actual time=0.128..0.139 rows=295 loops=1)
                      Group Key: inventory_movement_1.inventory_id
                      Batches: 1  Memory Usage: 61kB
                      ->  Seq Scan on inventory_movement inventory_movement_1  (cost=0.00..33.09 rows=1409 width=16) (actual time=0.003..0.054 rows=1409 loops=1)
  ->  Bitmap Heap Scan on inventory_movement  (cost=4.32..16.68 rows=5 width=16) (actual time=0.162..0.163 rows=9 loops=1)
        Recheck Cond: (inventory_id = (InitPlan 1).col1)
        Heap Blocks: exact=3
        ->  Bitmap Index Scan on movement_inventory_idx  (cost=0.00..4.31 rows=5 width=0) (actual time=0.160..0.160 rows=9 loops=1)
              Index Cond: (inventory_id = (InitPlan 1).col1)
Planning Time: 0.265 ms
Execution Time: 0.192 ms
```

## Full recall impact function

```sql
select recall_impact('ingredient_lot', (select id from ingredient_lot where lot_code = 'IL-2026-0144'));
```

```
Result  (cost=8.29..8.55 rows=1 width=32) (actual time=3.823..3.824 rows=1 loops=1)
  InitPlan 1
    ->  Index Scan using ingredient_lot_lot_code_key on ingredient_lot  (cost=0.27..8.29 rows=1 width=16) (actual time=0.006..0.006 rows=1 loops=1)
          Index Cond: (lot_code = 'IL-2026-0144'::text)
Planning Time: 0.295 ms
Execution Time: 3.838 ms
```
