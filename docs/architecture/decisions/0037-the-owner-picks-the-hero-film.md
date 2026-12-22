# 0037. The owner picks the home page's film from a prepared list

- Status: Proposed (the owner asked for it on 2026-12-22; the migration waits for a yes)
- Date: 2026-12-22
- Linear: CON-424

## Context

The owner wants to change the film at the top of the home page without a developer, for example between version 7 and the first film. A film for that place is more than a video file: two encodes within a weight budget, a first frame that is the page's main picture, a wide and an upright cut, and the seconds when it is too bright for the words over it (`sun`).

## Options

1. **Upload any video in the admin.** The most freedom. A phone's video weighs 50 MB or more, has no matching first frame, and makes the headline unreadable; encoding on the server needs a paid service or a long job, and Supabase storage pays for every play (CON-259).
2. **A list of prepared films, the choice kept in the database** (chosen).
3. **A setting in Vercel.** No database change, but a redeploy for each switch, in a tool the owner does not use.

## Decision

Option 2. The films are files of the site, listed in `lib/heroFilm.ts`. `business_facts.hero_film` keeps the key of the chosen one, null until the owner picks. It lives on that row because it follows the same rule: everyone reads it, only the owner changes it, and the history records who did.

- `lib/heroChoice.ts` reads it, cached under the tag `hero-film`, and falls back to the default film when it is missing, unknown or unreadable. The home page never fails because of it.
- Réglages, "Page d'accueil" plays each film and saves the choice; the site changes for the next visitor.
- The database checks the key's shape, not the list, so a new film needs no migration.

## Consequences

- A new film still goes through a developer once (`docs/runbooks/assets.md`), then the owner switches freely.
- A film's key is stored: never rename one. Removing a film sends the site back to the default.
- An upright cut may be borrowed (`ownTall: false`); the admin says so to the owner.
- Each film kept adds about 6 MB to the repo. Remove the ones the owner no longer wants.
