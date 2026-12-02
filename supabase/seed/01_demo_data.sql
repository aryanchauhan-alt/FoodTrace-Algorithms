-- Loads the FoodTrace demonstration supply chain (fictional "Vardhan Pradesh" region).
-- The generator lives in migration 20261119000600_demo_seed.sql so the app can also
-- reset it (public.reset_demo_data(), super admins only). Dates are relative to today.
select app.seed_demo_data();
