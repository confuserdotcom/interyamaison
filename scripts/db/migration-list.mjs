// CON-413: the pure half of migration-drift.mjs, so it can be tested without a database.
// It reads what `supabase migration list` printed and compares it with the files in
// supabase/migrations/. Nothing here runs a command.

/**
 * Arguments for `supabase migration list`.
 * `--workdir .` because CLI v3 takes --workdir as the folder that holds supabase/, used
 * exactly as given: the old `--workdir supabase` made it look in supabase/supabase/, so it
 * found no link and no local files. A bare `--remote` stays bare (the linked project);
 * `--remote=` with nothing after it is an error in CLI v3.
 * @param {string | undefined} remoteArg the script's own --remote or --remote=<ref> flag
 * @param {string} [dbUrl] the local database URL, when there is no --remote
 */
export function listArgs(remoteArg, dbUrl) {
  const args = ["migration", "list", "--workdir", ".", "--output-format", "json"];
  if (remoteArg) {
    const target = remoteArg.startsWith("--remote=") ? remoteArg.slice("--remote=".length) : "";
    args.push(target ? `--remote=${target}` : "--remote");
  } else if (dbUrl) {
    args.push("--db-url", dbUrl);
  }
  return args;
}

/** Every JSON object the CLI printed: one per line, or the whole output pretty-printed. */
function jsonObjects(out) {
  const found = [];
  const tryParse = (text) => {
    try {
      const v = JSON.parse(text);
      if (v && typeof v === "object") found.push(v);
    } catch {
      // not JSON: the noise the CLI and npm print around it
    }
  };
  for (const line of out.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith("{")) tryParse(t);
  }
  if (found.length === 0) {
    const start = out.indexOf("{");
    const end = out.lastIndexOf("}");
    if (start !== -1 && end > start) tryParse(out.slice(start, end + 1));
  }
  return found;
}

/**
 * The CLI's own error, when it printed one. CLI v3 prints errors as JSON on stdout,
 * {"_tag":"Error","error":{"code","message"}}, and only npm notices on stderr.
 * @param {string} out
 * @returns {string | null}
 */
export function cliError(out) {
  for (const v of jsonObjects(out)) {
    if (v._tag === "Error") return `${v.error?.code ?? "Error"}: ${v.error?.message ?? JSON.stringify(v)}`;
  }
  return null;
}

/**
 * Rows of the migration list: one per version, with whether the local and the target
 * side have it. Reads CLI v3 JSON and, as a fallback, the table older CLIs printed.
 * Returns [] when it recognises nothing; the caller must treat that as "could not read",
 * never as "nothing applied".
 * @param {string} out what the CLI printed on stdout
 * @returns {{ version: string, local: boolean, remote: boolean }[]}
 */
export function parseMigrationList(out) {
  const err = cliError(out);
  if (err) throw new Error(err);

  // CLI v3: {"migrations":[{"local","remote","time"}]}; an empty string means "not there".
  const list = jsonObjects(out).find((v) => Array.isArray(v.migrations));
  if (list) {
    const rows = [];
    for (const m of list.migrations) {
      const version = m.local || m.remote;
      if (version) rows.push({ version, local: Boolean(m.local), remote: Boolean(m.remote) });
    }
    return rows;
  }

  // Older CLIs: a table whose rows hold a version and two cells (local, remote). The
  // first column may be empty when only the target has the version. A cell is there
  // when it is not empty and not "-"; │ and | are the frame.
  const rows = [];
  for (const line of out.split(/\r?\n/)) {
    if (!/[│|]/.test(line)) continue;
    const cells = line.split(/[│|]/).map((c) => c.trim());
    // Drop the empty edges of a boxed row (│ a │ b │ c │), keep empty inner cells. Only
    // the box draws edges: in the plain table a leading | means an empty Local cell.
    if (/^\s*│/.test(line)) cells.shift();
    if (/│\s*$/.test(line)) cells.pop();
    const [local = "", remote = ""] = cells;
    const isVersion = (c) => /^\d{14}$/.test(c);
    if (!isVersion(local) && !isVersion(remote)) continue;
    rows.push({ version: isVersion(local) ? local : remote, local: isVersion(local), remote: isVersion(remote) });
  }
  return rows;
}

/**
 * Compare the files in supabase/migrations/ with the target's history.
 * @param {string[]} files the .sql file names
 * @param {{ version: string, remote: boolean }[]} rows from parseMigrationList
 */
export function compareDrift(files, rows) {
  const localFiles = files
    .filter((f) => f.endsWith(".sql"))
    .map((f) => ({ version: f.split("_")[0], file: f }))
    .sort((a, b) => a.version.localeCompare(b.version));
  const localVersions = new Set(localFiles.map((f) => f.version));
  const applied = new Set(rows.filter((r) => r.remote).map((r) => r.version));
  return {
    localCount: localFiles.length,
    appliedCount: applied.size,
    missingOnTarget: localFiles.filter((f) => !applied.has(f.version)).map((f) => f.file),
    targetOnly: [...applied].filter((v) => !localVersions.has(v)).sort(),
  };
}
