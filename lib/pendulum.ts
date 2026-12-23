// A mirror hung from one hook is a pendulum: nudge it and it swings, then
// settles. The motion is integrated from the real equation, with the mirror's
// real height, so a tall mirror swings slower than a small one.

export const GRAVITY = 9.81; // m/s²

export type Swing = {
  /** radians from vertical */
  angle: number;
  /** radians per second */
  velocity: number;
};

export const REST: Swing = { angle: 0, velocity: 0 };

/**
 * Length of the simple pendulum that swings like a flat plate of this height
 * hung from the middle of its top edge: I / (m·d) = (h²/3) / (h/2) = 2h/3.
 */
export const pendulumLength = (height: number) => (2 * height) / 3;

/** Small-swing period in seconds. */
export const period = (length: number) => 2 * Math.PI * Math.sqrt(length / GRAVITY);

const MAX_STEP = 1 / 240;

/**
 * Advances the swing by dt seconds: θ'' = −(g/L)·sin θ − c·θ'.
 * Semi-implicit Euler in small sub-steps, which stays stable when a frame is late.
 */
export function step(swing: Swing, length: number, dt: number, damping = 1.4): Swing {
  let { angle, velocity } = swing;
  const n = Math.max(1, Math.ceil(dt / MAX_STEP));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    velocity += (-(GRAVITY / length) * Math.sin(angle) - damping * velocity) * h;
    angle += velocity * h;
  }
  return { angle, velocity };
}

/**
 * The time a frame moves the swing on. Real time, so a device that draws a frame a second (a weak
 * phone, or a computer drawing in software) sees the same few seconds of swing as any other, not a
 * minute in slow motion (CON-281). The first frame after a tap carries the idle pause before it, so
 * it moves a 60th of a second at most; a later frame at most a second, which `step` stays stable over.
 */
export const swingDt = (dt: number, fresh: boolean) => Math.min(dt, fresh ? 1 / 60 : 1);

/** A push: adds speed, capped so the mirror never swings past a few degrees. */
export function nudge(swing: Swing, push: number, limit = 0.45): Swing {
  return { ...swing, velocity: Math.max(-limit, Math.min(limit, swing.velocity + push)) };
}
