/**
 * Which quality step (lib/quality.ts) the 3D view can hold, from the times its frames are drawn.
 *
 * It replaces drei's PerformanceMonitor, which did not fit this view (CON-261):
 * - it counted every "fast enough, go up" as a change of mind, even on the top step, and after four
 *   dropped to the lowest step for good: a computer drawing a steady 60 got there in 11 seconds;
 * - the view draws only when something changes, and it took the pauses between two movements for
 *   slow frames.
 */

/** one measure lasts this long, ms of uninterrupted drawing */
const SAMPLE_MS = 250;
/** this many measures make a decision, and more than this many of them must agree */
const SAMPLES = 10, AGREE = 7;
/** a longer gap between two frames is the view at rest, not a slow frame, ms */
const REST_MS = 250;
/** frames a second: under the first the step is too heavy, from the second there is room for more */
const SLOW = 40, FAST = 55;
/** a step that was too heavy this many times is not tried again */
const TRIES = 2;
/** so slow that waiting for the whole decision would be a second and a half of stutter: this many measures in a row are enough */
const CRAWL = 18, CRAWLS = 3;

export class FrameRate {
  private start = NaN;
  private last = NaN;
  private count = 0;
  private samples: number[] = [];
  private failed: number[] = [];

  /** `top`: the highest step there is */
  constructor(private top: number) {}

  /** a frame was drawn at `now` (ms) on `step`; returns the step to be on from here */
  frame(now: number, step: number): number {
    if (!(now - this.last <= REST_MS)) {
      // the first frame, or the first after a rest: a measure starts here, the finished ones stay
      this.start = this.last = now;
      this.count = 0;
      return step;
    }
    this.last = now;
    this.count++;
    const took = now - this.start;
    if (took < SAMPLE_MS) return step;
    this.samples.push((this.count / took) * 1000);
    this.start = now;
    this.count = 0;
    const crawling = this.samples.length >= CRAWLS && this.samples.slice(-CRAWLS).every((f) => f < CRAWL);
    if (crawling && step > 0) {
      this.samples = [];
      this.failed[step] = (this.failed[step] ?? 0) + 1;
      return step - 1;
    }
    if (this.samples.length < SAMPLES) return step;
    const slow = this.samples.filter((f) => f < SLOW).length, fast = this.samples.filter((f) => f >= FAST).length;
    this.samples = [];
    if (slow > AGREE && step > 0) {
      this.failed[step] = (this.failed[step] ?? 0) + 1;
      return step - 1;
    }
    if (fast > AGREE && step < this.top && (this.failed[step + 1] ?? 0) < TRIES) return step + 1;
    return step;
  }
}
