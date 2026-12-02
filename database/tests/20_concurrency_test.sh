#!/usr/bin/env bash
# Concurrency test: two sessions race to withdraw more units of the same lot than exist.
# The row lock taken by trg_apply_movement serialises them; exactly one must fail and
# stock must never go negative.
. "$(dirname "$0")/../../scripts/_env.sh"
set +e
Q() { psql "$DATABASE_URL" -qtA -v ON_ERROR_STOP=1 -c "$1"; }

INV=$(Q "select i.id from inventory i join finished_lot fl on fl.id=i.finished_lot_id
         where i.status='available' and fl.status='released' and fl.expiry_date>current_date and i.quantity_on_hand between 100 and 5000
         order by i.quantity_on_hand limit 1")
QTY=$(Q "select quantity_on_hand from inventory where id='$INV'")
TAKE=$(( QTY * 2 / 3 ))   # two takers of 2/3 each cannot both succeed

race() {
  psql "$DATABASE_URL" -qtA -c "begin;
     insert into inventory_movement (inventory_id, movement_type, quantity_delta, reason)
     values ('$INV','adjustment',-$TAKE,'Automated concurrency test (reversed below)');
     select pg_sleep(1.5);
     commit;" >/dev/null 2>"$1"
  echo $? > "$1.rc"
}
TMP=$(mktemp -d)
race "$TMP/a" & race "$TMP/b" & wait
AFTER=$(Q "select quantity_on_hand from inventory where id='$INV'")
OKS=$(cat "$TMP"/a.rc "$TMP"/b.rc | grep -c '^0$')
if [ "$OKS" = "1" ] && [ "$AFTER" = "$(( QTY - TAKE ))" ]; then
  echo "ok - concurrent stock withdrawal: one session committed, the other was rejected after waiting on the row lock ($QTY → $AFTER)"
  grep -ho 'insufficient stock[^"]*' "$TMP"/a "$TMP"/b | head -1 | sed 's/^/     loser: /'
else
  echo "FAIL - concurrent stock withdrawal: successes=$OKS before=$QTY after=$AFTER"; cat "$TMP"/a "$TMP"/b; exit 1
fi
# clean up the way a real ledger does: a compensating entry (history is append-only, never deleted)
Q "insert into inventory_movement (inventory_id, movement_type, quantity_delta, reason)
   values ('$INV','adjustment',$TAKE,'Reversal of automated concurrency test')" >/dev/null
[ "$(Q "select quantity_on_hand from inventory where id='$INV'")" = "$QTY" ] \
  && echo "ok - compensating ledger entry restored stock to $QTY" || { echo "FAIL - compensation"; exit 1; }
