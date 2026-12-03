/**
 * An e2e script that uses `checker()` must end with `process.exit(done() …)`.
 * A bare `done()` prints "N FAILED" but exits 0, so CI stays green; and an open
 * websocket or timer can keep the process running after the last check (CON-59).
 */
export function exitsWithFailures(source: string): boolean {
  if (!/=\s*checker\(\)/.test(source)) return true;
  return /process\.exit\(\s*done\(\)/.test(source);
}
