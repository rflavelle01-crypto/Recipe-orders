-- A household's verdict on a recipe (agreed): a favourite is suggested first, "not again" never is.
-- Covered by the recipes policies: only the household's own members can read or change it.
alter table public.recipes add column rating text check (rating in ('favourite', 'not_again'));
