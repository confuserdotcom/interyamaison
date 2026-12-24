#!/usr/bin/env bash
# Keeps one encrypted backup as a release of the private backup repository (ADR 0023), reads it back
# to prove it arrived whole, then removes the copies older than KEEP_DAYS.
#   GH_TOKEN=… BACKUP_REPO=owner/name scripts/backup/store.sh <file.tar.gz.gpg> <notes file>
# Refuses a repository that is not private, and a file that is not encrypted.
set -euo pipefail
file="${1:?encrypted backup}"; notes="${2:?notes file}"; repo="${BACKUP_REPO:?owner/name}"
keep_days="${KEEP_DAYS:-30}"
# whatever their age, the newest copies stay: a wrong clock or a long gap never empties the store
keep_min=7
tag="$(basename "$file" .tar.gz.gpg)"
case "$tag" in interya-backup-*) ;; *) echo "refusing: $tag is not named interya-backup-*" >&2; exit 1 ;; esac

private="$(gh api "repos/$repo" --jq .private)" || { echo "cannot read $repo: is BACKUP_REPO_TOKEN expired, or for another repository?" >&2; exit 1; }
[ "$private" = true ] || { echo "refusing: $repo is not private" >&2; exit 1; }
gpg --batch --list-packets --list-only "$file" 2>/dev/null | grep -q '^:symkey enc packet' || { echo "refusing: $file is not an encrypted backup" >&2; exit 1; }

gh release create "$tag" "$file" --repo "$repo" --title "$tag" --notes-file "$notes" > /dev/null

back="$(mktemp -d)"; trap 'rm -rf "$back"' EXIT
gh release download "$tag" --repo "$repo" --dir "$back"
cmp "$file" "$back/$(basename "$file")" || { echo "the stored copy differs from the backup" >&2; exit 1; }
echo "stored and read back: $tag"

# publishedAt, not createdAt: a release's createdAt is the date of the commit it points to
old="$(gh release list --repo "$repo" --limit 200 --json tagName,publishedAt | jq -r --argjson days "$keep_days" --argjson min "$keep_min" \
  '[.[] | select(.tagName | startswith("interya-backup-"))] | sort_by(.publishedAt) | reverse | .[$min:][]
   | select((.publishedAt | fromdateiso8601) < (now - $days * 86400)) | .tagName')"
for t in $old; do
  gh release delete "$t" --repo "$repo" --cleanup-tag --yes
  echo "removed, older than $keep_days days: $t"
done
