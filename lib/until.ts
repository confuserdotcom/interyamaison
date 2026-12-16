/**
 * Resolves true as soon as `ready()` holds, checked every `every` ms, or false once `ms` have gone by.
 * For waits that must never hang: something that may not come (a file on a slow line) gets a limit.
 */
export function until(ready: () => boolean, ms: number, every = 100): Promise<boolean> {
  if (ready()) return Promise.resolve(true);
  return new Promise((done) => {
    const start = Date.now();
    const id = setInterval(() => {
      if (ready()) { clearInterval(id); done(true); }
      else if (Date.now() - start >= ms) { clearInterval(id); done(false); }
    }, every);
  });
}
