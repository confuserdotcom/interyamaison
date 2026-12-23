# Troubleshooting

Known failures and their fixes. When you solve a new one, add it here.

| Symptom | Cause | Fix |
|---|---|---|
| `connect ECONNREFUSED 127.0.0.1:3112` in an e2e test | No build is serving on port 3112 | `npx next build && npx next start -p 3112` in another terminal |
| e2e test can't find Chrome | Chrome is not in the usual place | `CHROME=/path/to/chrome npm run e2e:…` |
| `npm run db:start` hangs or fails | Docker is not running, or the disk is nearly full | Start Docker Desktop; free about 10 GB |
| Admin login fails locally | The seed logins are missing or stale | `npm run db:seed-users` |
| Request forms say "too many requests" during tests | Every local test shares the same rate limit (127.0.0.1) | `npm run db:seed-users` clears it |
| Types fail after a migration | `lib/db/types.ts` is out of date | `npm run db:types` |
| `budget.mjs` fails | A room set is too heavy | See `assets.md`, "The budget" |
| `check-manifest.mjs` fails | A file the manifest names is missing in storage, or a different size | Re-publish the sets and commit the new manifest. See `assets.md`, "Where the files live" |
| `check:secrets` fails | A server key's name or value reached a browser file | Find the import: a server-only file is used by a client component. Move the code behind a server action or a route. |
| The studio shows a flat picture instead of 3D | The browser lost WebGL (weak phone, too many tabs) | This is the intended fallback. Close other tabs and reload. |
| `/api/cron` answers 503 | `CRON_SECRET` is not set, and the call had no valid ticket | Set it in Vercel (see `../admin-setup.md`) |
| Réglages, Automatisations says the last check is over an hour old | GitHub skipped runs, or the database's schedule is stopped or fails | `cron.md`, "Check" |
| An AI button only offers the fallback | No AI key is set | Expected. See `../ai.md`. |
| `git fetch` asks for a username | Git has no saved login on this machine | `gh auth login`, then retry |
