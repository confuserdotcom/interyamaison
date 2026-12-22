/**
 * Waiting for React to claim a node before a script changes it (CON-347).
 *
 * Pages stream in and hydrate after the layout's scripts start (slowest on `next dev`). A class or an
 * inline style set on a node React has not hydrated yet no longer matches the server's HTML, and React
 * reports a mismatch that hides real ones. Hydration puts React's fiber on each node it claims, under a
 * key of React's own: if a React version names it otherwise, `body` has none and nothing waits.
 */

/** React has claimed this node */
export const claimed = (el: object) => Object.keys(el).some((k) => k.startsWith("__reactFiber$"));

/** this page is React's and its keys look as expected: worth waiting for */
const reactPage = () => claimed(document.body);

const tick = () => new Promise((done) => setTimeout(done, 100));

/** resolves once every node `selector` finds is claimed, or after `limit` ms whatever happens */
export async function hydrated(selector: string, limit = 10_000) {
  if (!reactPage()) return;
  const end = performance.now() + limit;
  while (performance.now() < end && !Array.from(document.querySelectorAll(selector)).every(claimed)) await tick();
}

/** resolves once `el` is claimed, or after `limit` ms whatever happens */
export async function whenClaimed(el: Element, limit = 10_000) {
  if (!reactPage()) return;
  const end = performance.now() + limit;
  while (performance.now() < end && !claimed(el)) await tick();
}
