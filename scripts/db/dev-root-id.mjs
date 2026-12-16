// Which local dev root a script uses. Several sessions test against the same local Supabase, and
// dev-root.mjs deletes the root's two-step factor on every run, which signs every other session's
// root out mid-test (CON-123). DEV_ROOT=<name> (the issue id, e.g. con-123) gives a session its own
// root: root-<name>@interya.local, secret in scripts/db/.dev-root-<name>.json. Unset: the shared root.

/** @param {string | undefined} name usually process.env.DEV_ROOT */
export function devRootId(name) {
  if (!name) return { email: "root@interya.local", file: ".dev-root.json" };
  const id = name.toLowerCase();
  // the name ends up in an e-mail address and a file name: letters, digits and dashes only
  if (!/^[a-z0-9-]{1,40}$/.test(id)) throw new Error(`DEV_ROOT must be letters, digits and dashes (up to 40), e.g. con-123; got "${name}"`);
  return { email: `root-${id}@interya.local`, file: `.dev-root-${id}.json` };
}
