// A price per promotion phase, as the browser reads it (CON-352). No imports on purpose: this runs
// on every card, and the code that works the prices out (./phased) stays on the server.

/** what Price needs: the price to pay and, when a promotion lowered it, the list price */
export type PhasePrice = { unit: number; was?: number };

/** the entry for a phase; a phase past the end (should not happen) keeps the last known price */
export const priceInPhase = (prices: PhasePrice[], phase: number): PhasePrice => prices[Math.min(Math.max(phase, 0), prices.length - 1)];
