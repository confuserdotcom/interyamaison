// The version of the studio address format (CON-16).
//
// A studio address (e.g. /fr/creer?r=living&s=arch&w=80) holds a whole piece.
// It is shared between people and copied into orders (`config.query`), so an
// old address must open the same piece for years. The `v` parameter says which
// format an address uses.
//
// Rules:
// - No `v` means version 1. Every address written before CON-16 has no `v`.
// - While version 1 is the only version, writers leave `v` out. That keeps new
//   addresses identical to the old ones, and saves room in the 600-character
//   order snapshot. The first change to the format sets LINK_VERSION to 2, makes
//   the writers add `v=2`, and adds a step below that turns a version 1 address
//   into version 2.
// - Raise the version when an existing field changes meaning or goes away. An
//   optional new field whose absence means exactly the old behaviour does not
//   need one: `fo` and `pm` (a frame with its own outline, ADR 0010) are such.
// - An address with a version newer than this code knows is still read field by
//   field. Unknown or broken fields already fall back to safe values, which is
//   better than throwing the whole design away.
//
// Golden tests: lib/linkFormat.golden.test.ts (never update its snapshot to
// make a change pass) and lib/linkVersion.test.ts.

export const LINK_VERSION = 1;

/** The format version of an address. No `v`, or a broken one, means 1. */
export function linkVersion(q: URLSearchParams): number {
  const v = Number(q.get("v"));
  return Number.isInteger(v) && v >= 1 ? v : 1;
}

/**
 * Returns a copy of the address in the current format, without `v`, ready for
 * the field parsers in lib/mirror.ts and lib/shop/pieces.ts.
 * Version 1 is the current format, so today this only drops `v`.
 */
export function toCurrentLink(q: URLSearchParams): URLSearchParams {
  const out = new URLSearchParams(q);
  out.delete("v");
  // Upgrade steps go here, oldest first, e.g.:
  // if (linkVersion(q) < 2) { ...rename or convert fields from v1 to v2... }
  return out;
}
