-- Who has asked for something that's "Coming soon" (agreed). One row a person for each feature.
create table public.feature_requests (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  feature text not null check (feature in ('online_ideas')),
  created_at timestamptz not null default now(),
  primary key (user_id, feature)
);
alter table public.feature_requests enable row level security;
revoke all on public.feature_requests from anon, authenticated;
grant select on public.feature_requests to authenticated;
grant insert (feature) on public.feature_requests to authenticated;
create policy "see your own requests" on public.feature_requests for select to authenticated using (user_id = (select auth.uid()));
create policy "make your own requests" on public.feature_requests for insert to authenticated with check (user_id = (select auth.uid()));
