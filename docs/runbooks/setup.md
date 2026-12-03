# Setup: from a fresh machine to the site running

About 30 minutes the first time. Every command runs from the repo's root folder (the one with `package.json`).

## 1. What to install

| Tool | Why | Check it works |
|---|---|---|
| Node.js 22 or newer | Runs the site and the scripts | `node -v` prints `v22…` or higher |
| Git | Gets the code | `git --version` |
| Docker Desktop | Runs the local database | Docker's whale icon is steady; `docker ps` prints a table |
| Google Chrome | The e2e tests drive it | It opens. If it is not in the usual place, set `CHROME=/path/to/chrome` |
| Blender 4.x (only for 3D room work) | Builds room sets | `blender --version` |
| ffmpeg (only for `e2e:studio`) | Records the studio test | `ffmpeg -version` |

Leave about 10 GB free on the disk for Docker's database images.

## 2. Get the code and its packages

```bash
git clone <repo url> site
cd site
npm ci
```

`npm ci` installs exactly what `package-lock.json` lists. The Supabase command-line tool comes with it (`npx supabase`).

## 3. The site alone, without a database

```bash
npm run dev
```

Open http://localhost:3000. It redirects to `/fr`. The shop, the catalogue and the 3D studio work. The forms fall back to writing an e-mail, and the admin needs the database (step 4).

## 4. The local database

```bash
npm run db:start          # starts Postgres, Auth and Storage in Docker (first time: a few minutes)
npx supabase status -o env   # prints the local URL and keys
```

Create `.env.local` from `.env.example`, and paste in the three local values from the command above:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

These local keys are public demo keys that only work on your machine. **Never put a real key (from Vercel or a live project) in `.env.local`, in a commit, or in a chat.**

Then:

```bash
npm run db:reset          # builds the database from supabase/migrations
npm run db:seed-users     # creates the local test logins
npm run dev
```

Open http://localhost:3000/admin. The logins are listed in `scripts/db/seed-users.mjs`. The manager's authenticator secret is written to `scripts/db/.seed-state.json` (not in git).

## 5. Optional keys

Every outside service is off until its key is set, and the site works without it. The names, what each switches on, and where to set it in Vercel are in `../admin-setup.md` (e-mail, card payment, WhatsApp, push, analytics, cron) and `../ai.md` (AI features). Only the names belong in docs; the values live in Vercel.

## 6. Check that everything works

```bash
npm run check
```

It must end with no errors. If it fails, see `troubleshooting.md`.

## 7. Stop

```bash
npm run db:stop
```
