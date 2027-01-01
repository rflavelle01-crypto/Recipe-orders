-- Reading a cookbook photo is coming soon too, and can be asked for (agreed).
alter table public.feature_requests drop constraint feature_requests_feature_check;
alter table public.feature_requests add constraint feature_requests_feature_check check (feature in ('online_ideas', 'cookbook_photo'));
