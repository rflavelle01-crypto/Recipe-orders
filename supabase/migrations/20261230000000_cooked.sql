-- Cooked (agreed, milestone 13): a dinner marked as made. Members of the household set it, as for
-- the rest of week_days (policy week_days_all).
alter table public.week_days add column cooked_at timestamptz;
