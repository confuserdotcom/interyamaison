-- CON-424, ADR 0037: the owner picks the home page's film in the admin. The films themselves are
-- files of the site (lib/heroFilm.ts); only the chosen one's key is kept here. Null: never picked,
-- the site plays its default film. The key's shape is checked, not the list: a new film then needs
-- no migration, and the site falls back to the default for a key it does not know.
alter table public.business_facts
  add column hero_film text check (hero_film ~ '^[a-z0-9-]{1,40}$');

-- same rule as the other facts: everyone reads, only the owner changes (policy "owner edits facts")
grant update (hero_film) on public.business_facts to authenticated;
