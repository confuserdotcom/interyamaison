# Backups and restore

Why it is done this way: ADR 0023. In one line: the live project is on Supabase's Free plan, which
keeps **no** backups, and no plan's backups include Storage files, so we take our own every night
and prove each one by restoring it.

## What is backed up

| What | How | How often | Kept |
| --- | --- | --- | --- |
| The database: every table, the staff accounts (`auth`), the file records (`storage`), roles and schema | `scripts/backup/dump.sh` (`supabase db dump`: roles.sql, schema.sql, data.sql, counts.txt) | every night at 02:17 UTC | 30 days |
| Every Storage file, all buckets (`invoices`, `work`, `request-files`, `products`, `gallery`, `room-sets`, …) | `scripts/backup/files.mjs` (files, files.txt, manifest.tsv with each file's type) | every night | 30 days |

Both go into one file, `interya-backup-<date>.tar.gz.gpg`, encrypted with AES-256 and
`BACKUP_PASSPHRASE`, kept as an artifact of the **backup** workflow (GitHub, Actions tab, backup,
a run, "Artifacts"). Nothing unencrypted is uploaded.

Every night the same job restores the dump into a blank Supabase on the runner and checks that every
table has exactly as many rows as the dump. The run's summary shows the encrypted size, the restore
time, the rows of `orders`, `payments` and `shop_orders`, and the files per bucket. A failed backup
or a failed restore turns the run red, and GitHub e-mails about a failed scheduled run.

## Setting it up (once)

The job needs four repository secrets. Until all four are set, each run does nothing and shows a
warning. Never paste these into a file, a commit or a chat: `gh secret set` asks for the value
without showing it.

1. **The passphrase.** A developer makes it and sets it, and the owner keeps a copy:
   ```bash
   openssl rand -base64 36 > ~/Desktop/interya-backup-passphrase.txt
   gh secret set BACKUP_PASSPHRASE < ~/Desktop/interya-backup-passphrase.txt
   ```
   The owner puts the file's one line in the password manager as "Interya backup passphrase", then
   deletes the file. **Without it no backup can ever be opened**, and GitHub never shows it again.
2. **The database address** (Supabase dashboard, the live project, "Connect", **Session pooler**,
   the URI with the database password filled in; GitHub's machines have no IPv6, which the direct
   connection needs):
   ```bash
   gh secret set SUPABASE_DB_URL
   ```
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

If the database password is ever changed, update `SUPABASE_DB_URL` the same way.

## Opening a backup

```bash
gh run list --workflow backup --limit 5                     # pick a run
gh run download <run id> --dir ~/interya-restore            # the .tar.gz.gpg
cd ~/interya-restore/interya-backup-*/
gpg --decrypt interya-backup-*.tar.gz.gpg | tar -xzf -      # asks for the passphrase
```

You now have `db/` (roles.sql, schema.sql, data.sql, counts.txt) and `files/` (one folder per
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

It puts each file back with the type it had, and prints "n of n files put back" per bucket.

### A drill on your own machine (no live data needed)

```bash
mkdir -p /tmp/drill && cd /tmp/drill && npx --prefix <repo> supabase init --force
sed -i '' 's/^project_id = .*/project_id = "drill"/' supabase/config.toml
npx --prefix <repo> supabase start -x studio,imgproxy,realtime,edge-runtime,logflare,vector,supavisor,postgres-meta,mailpit
<repo>/scripts/backup/restore-check.sh <opened backup>/db supabase_db_drill
npx --prefix <repo> supabase stop --no-backup        # throws the drill database away
```

`restore-check.sh` refuses the working local database (`supabase_db_site`).

## Drills

| Date | Source | Restore | What was checked | Result |
| --- | --- | --- | --- | --- |
| 2026-12-16 | local database (94 tables: 130 `orders`, 69 `payments`, 127 `shop_orders`, 81 staff accounts; 9 files) | blank local Supabase, under 1 s for the database | every table's row count; staff accounts, profiles and file records; every file read back byte for byte with its type; a wrong count is caught | pass |
| next | the live project, first run of the workflow | runner, nightly | the run summary | to fill in |
