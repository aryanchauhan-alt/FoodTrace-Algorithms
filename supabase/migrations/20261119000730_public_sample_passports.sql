-- =============================================================================
-- FoodTrace — 0730 sample product passports for the public home page
-- Returns the QR tokens of two real finished lots (one safe, one recalled) so visitors can try the
-- passport without a physical pack. QR tokens are printed on packs, so they are public by design.
-- =============================================================================
create or replace function public.public_sample_passports() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'safe', (select jsonb_build_object('token', fl.qr_token, 'product', p.name)
               from public.finished_lot fl join public.production_batch pb on pb.id = fl.batch_id
               join public.product p on p.id = pb.product_id
              where fl.status = 'released' and fl.expiry_date > current_date + 30
                and exists (select 1 from public.quality_test q where q.finished_lot_id = fl.id and q.result = 'pass')
              order by fl.packaged_on desc limit 1),
    'recalled', (select jsonb_build_object('token', fl.qr_token, 'product', p.name)
               from public.finished_lot fl join public.production_batch pb on pb.id = fl.batch_id
               join public.product p on p.id = pb.product_id
              where fl.status = 'recalled' order by fl.packaged_on desc limit 1))
$$;
revoke execute on function public.public_sample_passports() from public;
grant execute on function public.public_sample_passports() to anon, authenticated;
