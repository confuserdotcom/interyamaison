/**
 * The admin's sound effects (CON-348, ADR 0029): a few soft piano notes from the SND "piano" kit
 * (snd.dev, sound design by Ayako Taniguchi, free for commercial use), cut to one file per sound
 * in public/admin/sounds. They mark what the person just did (saved, refused, opened, done) and
 * never what they are merely doing (typing, hovering, moving between pages).
 *
 * Rules:
 * - nothing loads or plays before the first click or key press on the page (browsers refuse
 *   sound before it, and a page that waits for nothing should fetch nothing);
 * - nothing plays in a hidden tab, or when the person turned sounds off (Settings, kept on this
 *   device in localStorage);
 * - when two sounds come together (an action's own sound, then its toast), the more meaningful
 *   one plays and the other is dropped, so a moment never sounds twice.
 */

export type SoundName = "success" | "caution" | "celebration" | "toggle-on" | "toggle-off" | "open" | "close" | "disabled" | "notification";

export const SOUNDS: readonly SoundName[] = ["success", "caution", "celebration", "toggle-on", "toggle-off", "open", "close", "disabled", "notification"];

/**
 * Each sound's loudness, so they sit together at one level. Measured with ffmpeg volumedetect
 * (mean dB): success -18.3, caution -22.8, celebration -23.6, toggles about -22, open -22.9,
 * close -21.0, disabled -24.0; each is brought near -24 dB, and the toggles, heard most often,
 * a little under. notification (CON-350) measured -30.2 over its 3 s, most of it a fading tail; its
 * file is cut 2.9 dB louder (-27.3 mean, peak -6.7) and plays at 1, so an alert that comes unasked
 * stays soft.
 */
export const GAIN: Record<SoundName, number> = {
  success: 0.52,
  caution: 0.87,
  celebration: 0.95,
  "toggle-on": 0.55,
  "toggle-off": 0.55,
  open: 0.7,
  close: 0.6,
  disabled: 1,
  notification: 1,
};

/** the whole set's volume: under the system's own sounds */
export const MASTER = 0.45;

/** which sound wins when two come within WINDOW_MS of each other: the higher number */
export const RANK: Record<SoundName, number> = {
  celebration: 5,
  caution: 4,
  success: 3,
  notification: 3,
  disabled: 2,
  open: 1,
  close: 1,
  "toggle-on": 1,
  "toggle-off": 1,
};
export const WINDOW_MS = 300;

/**
 * Whether `next` may play, given the last sound that played and when. Pure, so it is tested:
 * a moment that already sounded keeps its sound against a lesser one that follows it.
 */
export function mayPlay(last: { name: SoundName; at: number } | null, next: SoundName, now: number): boolean {
  if (!last || now - last.at >= WINDOW_MS) return true;
  return RANK[next] > RANK[last.name];
}

export const SOUND_KEY = "adm-sound";
const EVENT = "adm-sound-change";

/** sounds are on unless this device turned them off */
export function soundOn(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean) {
  try {
    if (on) localStorage.removeItem(SOUND_KEY);
    else localStorage.setItem(SOUND_KEY, "off");
  } catch {
    // private mode: the choice lasts for this page only
  }
  window.dispatchEvent(new Event(EVENT));
}

/** for useSyncExternalStore: the switch in Settings and the user menu stay in step */
export function subscribeSound(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

let ctx: AudioContext | null = null;
const buffers = new Map<SoundName, Promise<AudioBuffer | null>>();
let last: { name: SoundName; at: number } | null = null;

function load(name: SoundName): Promise<AudioBuffer | null> {
  let b = buffers.get(name);
  if (!b) {
    const c = ctx;
    b = c
      ? fetch(`/admin/sounds/${name}.mp3`)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
          .then((a) => c.decodeAudioData(a))
          .catch(() => {
            // not kept: on the sign-in page the proxy answers with the login page, and after
            // signing in (a client-side move) the next play must fetch the sound again
            buffers.delete(name);
            return null;
          })
      : Promise.resolve(null);
    if (c) buffers.set(name, b);
  }
  return b;
}

/**
 * Called on the first click or key press (SoundEffects does it): creates the audio context the
 * browser now allows, then fetches the set (about 120 KB) when the page is idle.
 */
export function unlockSound() {
  if (ctx || typeof window === "undefined" || !("AudioContext" in window)) return;
  ctx = new AudioContext();
  const fetchAll = () => SOUNDS.forEach((n) => void load(n));
  if ("requestIdleCallback" in window) window.requestIdleCallback(fetchAll);
  else setTimeout(fetchAll, 200);
}

/** plays a sound if it may: sounds on, tab shown, unlocked, and not drowned by a stronger one */
export function play(name: SoundName) {
  if (!ctx || document.hidden || !soundOn()) return;
  const now = performance.now();
  if (!mayPlay(last, name, now)) return;
  last = { name, at: now };
  const c = ctx;
  void load(name).then((buf) => {
    if (!buf || last?.name !== name) return; // a stronger sound came while this one loaded
    if (c.state === "suspended") void c.resume();
    const src = c.createBufferSource();
    const gain = c.createGain();
    gain.gain.value = GAIN[name] * MASTER;
    src.buffer = buf;
    src.connect(gain).connect(c.destination);
    src.start();
  });
}
