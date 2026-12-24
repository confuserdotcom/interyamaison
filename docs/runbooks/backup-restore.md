# Backups and restore

Why it is done this way: ADR 0023. In one line: the live project is on Supabase's Free plan, which
keeps **no** backups, and no plan's backups include Storage files, so we take our own every night
and prove each one by restoring it.

## What is backed up

| What | How | How often | Kept |
| --- | --- | --- | --- |
| The database: every table, the staff accounts (`auth`), the file records (`storage`), roles and schema | `scripts/backup/dump.sh` (`supabase db dump`: roles.sql, schema.sql, data.sql, counts.txt) | every night at 02:17 UTC | 30 days |
| Every Storage file except the 3D rooms (`invoices`, `work`, `request-files`, `receipts`, `products`, `gallery`, …) | `scripts/backup/files.mjs --skip=room-sets` (files, files.txt, manifest.tsv with each file's type and sha256) | every night | 30 days |

**Not copied: `room-sets`** (the 3D rooms, 287 MB). They are rebuilt rather than restored: every
published file is named by its SHA-256 in `lib/roomFiles.json`, `node scripts/rooms/download.mjs`
keeps a copy on the developer's machine, and `node scripts/rooms/publish.mjs --yes` uploads them
again (`assets.md`). Copying them every night would use more egress than the free plan gives in a
month (CON-259).

Both go into one file, `interya-backup-<date>-<time>.tar.gz.gpg`, encrypted with AES-256 and
`BACKUP_PASSPHRASE`, kept 30 days as a release of the **private** repository
`confuserdotcom/interya-backups` (`scripts/backup/store.sh`, which refuses a public repository, reads
the stored copy back, and always keeps the newest seven). Nothing unencrypted is uploaded.

**This repository is public** (since 2026-12-24): anyone can read its logs and summaries and download
its artifacts. Until the fifth secret, `BACKUP_REPO_TOKEN`, is set, the encrypted file still goes to an
artifact here, with a warning. The artifacts of 23 and 24 December 2026 were left in place and expire
on 22 and 23 January 2027.

Every night the same job restores the dump into a blank Supabase on the runner and checks that every
table has exactly as many rows as the dump. Then it puts every file back into that blank Supabase
(`files-restore.mjs`) and reads each one back (`files-check.mjs`): same size, same sha256 as
`manifest.tsv`, and five rows each of `order_photos`, `shop_receipts`, `gallery_photos`,
`request_files` and `invoices` find their file (CON-392). A row whose file was already missing on
live is a warning, not a failure: the restore cannot bring back what was never there.

The restore time, the rows of `orders`, `payments` and `shop_orders`, and per bucket the files in the
backup, restored and matched are in the private release's notes, and in `notes.txt` inside the backup.
The public run says only that it passed. When a check fails, its log names the tables or files at
fault, without counts for tables. A failed backup, a failed upload, a failed restore or one file missing or different turns the run red, and GitHub
e-mails about a failed scheduled run.

**Testing the alarm:** run the workflow by hand (Actions, backup, Run workflow) with "Test the alarm"
ticked. It deletes one restored file before the check, and the run must go red.

**Time and disk:** on a local drill (159 files, 2.6 MB) putting the files back took 1 s and reading
them back about as long. The runner keeps the files twice at most (the copy and the encrypted
archive); at today's size that is a few MB of the runner's 14 GB. Egress: the check reads the drill
on the runner, never live, so it costs nothing on the free plan.

## Setting it up (once)

The job needs four repository secrets, and a fifth for where the copy goes (step 5). Until the first four are set, each run does nothing and shows a
warning. Never paste these into a file, a commit or a chat: `gh secret set` asks for the value
without showing it.

1. **The passphrase.** A developer makes it and sets it, and the owner keeps a copy:
   ```bash
   openssl rand -base64 36 > ~/Desktop/interya-backup-passphrase.txt
   gh secret set BACKUP_PASSPHRASE < ~/Desktop/interya-backup-passphrase.txt
   ```
   The owner puts the file's one line in the password manager as "Interya backup passphrase", then
   deletes the file. **Without it no backup can ever be opened**, and GitHub never shows it again.
2. **The database address**: the session pooler URI (GitHub's machines have no IPv6, which the
   direct connection needs), `postgresql://postgres.<ref>:<password>@aws-1-eu-west-1.pooler.supabase.com:5432/postgres`.
   Done on 2026-12-16 (CON-246) without the password ever being shown: in the dashboard, the live
   project, Project Settings, Database, "Reset password", "Generate a password", "Copy", "Reset
   password"; then a script read the clipboard, checked the password against the pooler, ran
   `gh secret set SUPABASE_DB_URL` with the URI on stdin and emptied the clipboard. Nobody holds the
   password since: to use it elsewhere, reset it again and set the secret again.
3. **The project URL and its service-role key.** With the Supabase CLI signed in (`npx supabase
   login`), a developer sets both without the key ever showing (the live ref is `bsbenywrlxxrfmuewcfw`,
   project "Interya"):
   ```bash
   REF=bsbenywrlxxrfmuewcfw
   printf 'https://%s.supabase.co' "$REF" | gh secret set BACKUP_SUPABASE_URL
   npx supabase projects api-keys --project-ref $REF -o json \
     | jq -r '[.[]|select(.name=="service_role")][0].api_key' | gh secret set BACKUP_SERVICE_ROLE_KEY
   ```
   Why the database password in step 2 cannot be done the same way: Supabase never shows it again,
   and the CLI's dump switches to the `postgres` role, which a separate backup role is not allowed to
   do. So it is the `postgres` password, from the dashboard.
4. Run it once by hand: `gh workflow run backup`, then `gh run watch` (or Actions, backup, "Run
   workflow"). Check the summary, then write the first live drill into "Drills" below.

5. **The key to the private repository.** The owner makes it on GitHub: Settings, Developer settings,
   Personal access tokens, Fine-grained tokens, "Generate new token". Repository access: "Only select
   repositories", `interya-backups`. Permissions: Repository permissions, Contents, "Read and write".
   Nothing else. Then, in this repository's folder, paste it when asked (it does not show):
   ```bash
   gh secret set BACKUP_REPO_TOKEN
   ```
   It expires on the date chosen there (a year at most is wise). From that night on the run is red and
   no copy is kept until a new one is set the same way: note the date.

If the database password is ever changed, update `SUPABASE_DB_URL` the same way.

## Opening a backup

```bash
gh release list --repo confuserdotcom/interya-backups       # pick a night
gh release download <its tag> --repo confuserdotcom/interya-backups --dir ~/interya-restore
cd ~/interya-restore
gpg --decrypt interya-backup-*.tar.gz.gpg | tar -xzf -      # asks for the passphrase
```

(A copy kept as an artifact: `gh run list --workflow backup`, then `gh run download <run id>`.)

You now have `notes.txt`, `db/` (roles.sql, schema.sql, data.sql, counts.txt) and `files/` (one folder per
bucket, files.txt, manifest.tsv). This is client data: keep it on an encrypted disk and delete it
when done.

## Restoring

**Never restore into the live project without the owner's yes.** Restore into a new, empty project
first, check it, then point the site at it (or copy what is missing back), as the owner decides.

### The database, into a new empty project

From the folder you opened (Supabase's documented restore: one transaction, stops at the first
error; triggers off while the rows are copied):

```bash
psql "<new project's session pooler URI>" --single-transaction -v ON_ERROR_STOP=1 \
  -f db/roles.sql -f db/schema.sql \
  -c 'SET session_replication_role = replica' -f db/data.sql
```

Then compare: for each line of `db/counts.txt` (`schema.table rows`), `select count(*)` on the new
project gives the same number. `scripts/backup/restore-check.sh` does exactly that against a local
container.

### The files

After the database (the buckets must exist):

```bash
SUPABASE_URL=<new project URL> SUPABASE_SERVICE_ROLE_KEY=<its key> \
  node scripts/backup/files-restore.mjs files
```

It puts each file back with the type it had, and prints "n of n files put back" per bucket. Then:

```bash
SUPABASE_URL=<new project URL> SUPABASE_SERVICE_ROLE_KEY=<its key> \
  node scripts/backup/files-check.mjs files
```

It reads each file back and compares its size and sha256 with `manifest.tsv`. It refuses any URL
that is not `127.0.0.1` or `localhost`: on a real project, reading every file costs egress. To check
a restore into a new hosted project, compare `files.txt` with the bucket listing in the dashboard.

The backup does not hold the schedule that wakes the timed work, so a copy never calls the live site.
When the restored project becomes the live one, start it again: `cron.md`.

### A drill on your own machine (no live data needed)

```bash
mkdir -p /tmp/drill && cd /tmp/drill && npx --prefix <repo> supabase init --force
sed -i '' 's/^project_id = .*/project_id = "drill"/' supabase/config.toml
npx --prefix <repo> supabase start -x studio,imgproxy,realtime,edge-runtime,logflare,vector,supavisor,postgres-meta,mailpit
<repo>/scripts/backup/restore-check.sh <opened backup>/db supabase_db_drill
eval "$(npx --prefix <repo> supabase status -o env | grep -E '^(API_URL|SERVICE_ROLE_KEY)=')"
SUPABASE_URL=$API_URL SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY node <repo>/scripts/backup/files-restore.mjs <opened backup>/files
SUPABASE_URL=$API_URL SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY node <repo>/scripts/backup/files-check.mjs <opened backup>/files
npx --prefix <repo> supabase stop --no-backup        # throws the drill database away
```

`restore-check.sh` refuses the working local database (`supabase_db_site`).

**The drill runs the live sign-in service's version.** The `auth` tables in a dump follow the live
project's version of Supabase Auth, and a blank Supabase starts the version built into our CLI. One
release apart, the restore stops on a column the older one lacks (2026-12-16: live v2.199.0, CLI
v2.198.0, `column "client_auth_method" of relation "custom_oauth_providers" does not exist`). So the
workflow reads the live version from `/auth/v1/health` and writes it to `supabase/.temp/gotrue-version`
before `supabase start`, as `supabase link` would. Do the same for a drill by hand.

## Drills

| Date | Source | Restore | What was checked | Result |
| --- | --- | --- | --- | --- |
| 2026-12-16 | local database (94 tables: 130 `orders`, 69 `payments`, 127 `shop_orders`, 81 staff accounts; 9 files) | blank local Supabase, under 1 s for the database | every table's row count; staff accounts, profiles and file records; every file read back byte for byte with its type; a wrong count is caught | pass |
| 2026-12-16 | the live project, first run of the workflow (run 49916645195) | runner | dump and files copied (room-sets 176 files, 287 MB) | **fail**: the restore stopped on the auth version gap above, and the run still showed green because the step piped into `tee` without pipefail. Both fixed in CON-259; room-sets no longer copied |
| 2026-12-16 | the live project, the workflow with the CON-259 fixes (run 49919587179, from its branch) | blank Supabase on the runner, auth v2.199.0 as live, under 1 s | every table's row count (91 tables: 5 `orders`, 8 `payments`, 2 `shop_orders`); room-sets skipped, the other 7 buckets hold no file yet | pass |
| 2026-12-21 | local database (97 tables: 467 `orders`, 216 `payments`, 387 `shop_orders`; 159 files in 7 buckets, 2.6 MB), the nightly step's own commands (CON-392) | blank local Supabase "drill": database 1 s, files 1 s | every table's row count; every file put back and read back (size and sha256); rows that name a file find it; one file deleted after the restore turns the step red (exit 1) | pass |
| 2026-12-21 | the live project, the workflow with the files step (runs 50699543290 and 50702592601, from the CON-392 branch) | blank Supabase on the runner | 94 tables match; uploads 10 of 10 files restored and matched (the other buckets hold no file on live yet); with "Test the alarm", 9 of 10 match and the run is red | pass |
