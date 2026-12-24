# 0023. Our own nightly backups, encrypted, restored every night to prove them

- Status: Accepted
- Date: 2026-12-16
- Decided by: the owner ("do the best thing", 2026-12-16, after hearing the plan; a yes for the nightly job to read the live database)
- Linear: CON-216 (audit decision 8)

## Context

The live Supabase project is on the **Free** plan; an upgrade is being considered. Supabase's docs
and pricing page (read 2026-12-16):

- Free: **no automatic backups**. Supabase recommends that Free projects "regularly export their
  data using the Supabase CLI `db dump` command and maintain off-site backups".
- Pro: daily backups kept 7 days, restored from the dashboard. Point-in-time recovery is an add-on
  from Pro, about $100 a month per 7 days kept.
- On every plan, database backups **do not include Storage files** (invoices, workshop photos,
  request files), only their metadata.

So today a dropped table, a bad migration or a deleted project would lose orders, payments and
client files for good. A backup nobody has restored is also only a guess.

## Options

1. **Upgrade to Pro and rely on it.** Good: one click. Bad: costs money every month, still leaves
   the Storage files out, keeps the copies inside the same provider, and the owner has not decided.
2. **A dump on someone's laptop now and then.** Good: free. Bad: depends on a person remembering,
   the copy sits unencrypted on a laptop, and nobody proves it restores.
3. **A nightly GitHub Actions job.** It dumps the database the way Supabase documents (roles,
   schema, data), copies every Storage file, restores the dump into a blank Supabase on the runner
   and checks every table's row count, then encrypts it all and keeps it 30 days as a workflow
   artifact.

## Decision

Option 3, whatever the plan. If the project moves to Pro, Supabase's daily backups come on top:
two independent copies, one outside Supabase.

- **What:** `scripts/backup/dump.sh` (roles.sql, schema.sql, data.sql and the row count per table),
  `scripts/backup/files.mjs` (every bucket, every file), `scripts/backup/restore-check.sh`
  (restore into a blank database, compare every table).
- **When:** 02:17 UTC every night (`.github/workflows/backup.yml`), and by hand from the Actions tab.
- **Proof:** the restore runs in the same job, every night. A backup whose restore fails turns the
  job red; GitHub e-mails on a failed scheduled run.
- **Encryption:** symmetric AES-256 (`gpg --symmetric`) with a long passphrase. The passphrase
  lives in two places only: the `BACKUP_PASSPHRASE` secret (GitHub never shows it again) and the
  owner's password manager. A public-key scheme was weighed: it would keep GitHub from ever being
  able to open a copy, but the job already holds the database password, which opens the live data
  itself, so it would add steps for the owner and no real protection.
- **Where:** workflow artifacts of the private repository, kept 30 days. (Changed on 2026-12-24, see
  the update below.) Nothing unencrypted is
  uploaded; the runner is thrown away after each run.
- **Secrets:** `SUPABASE_DB_URL` (the session pooler URI: GitHub runners have no IPv6, which the
  direct connection needs), `BACKUP_SUPABASE_URL`, `BACKUP_SERVICE_ROLE_KEY`, `BACKUP_PASSPHRASE`.
  Until all four are set the job does nothing and says so.

## Update, 2026-12-24: a private repository of their own (CON-449)

The code repository became public, and with it every artifact, log and run summary. The owner asked for
the backups to be moved. Each night is now a release of the private `confuserdotcom/interya-backups`,
still encrypted, and the counts are in its notes instead of the public summary. Releases, not commits:
an old copy can really be deleted, and files up to 2 GB fit. Not an object store (R2, B2): one more
account, for the same result at today's 18 MB a night. The cost is a fifth secret,
`BACKUP_REPO_TOKEN`, limited to that repository, which expires and must be renewed.

## Consequences

- Losing the passphrase means losing every backup: the runbook says to store it in the password
  manager before the first run.
- Artifacts count against the repository's storage quota. The first runs record the encrypted
  size in the job summary; if 30 copies grow too large, keep files weekly, or move the copies to
  an object store (Cloudflare R2, Backblaze B2) with a new ADR.
- A restore to the live project is a deliberate act with the owner's yes, step by step in
  `docs/runbooks/backup-restore.md`. The nightly check only ever restores into a throwaway database.
