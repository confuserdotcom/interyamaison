# 0029. The admin answers with small movements and soft sounds

- Status: Accepted
- Date: 2026-12-20
- Decided by: the owner (asked for micro-animations and sound effects on 2026-12-20, and chose the SND "piano" kit); the session working on CON-348
- Linear: CON-348

## Context

The admin design spec (`docs/specs/2026-11-18-admin-design.md`, Motion) kept motion to a minimum:
a 150 ms colour change on hover, sheets that slide. In practice most hand-built controls had no
transition at all (measured: `transition: all 0s` on buttons, tabs, links and checkboxes). The
owner wants the admin to "feel very good", with micro-animations and sound effects. The sounds must
come from a library made by people, not be generated.

## Decision

### Motion: feedback, never decoration

1. **One layer, `motion`** (`app/admin/motion.css`), placed by `astryx.css` under Astryx, the
   legacy components and Tailwind. Whatever those set wins, so Astryx's measured springs (sheets,
   switches, segmented controls, menus) stay as they are. The layer only fills the gaps:
   - colours ease (150 ms) on every control and table row;
   - a press sinks (`scale: 0.97`, 160 ms, strong ease-out), and a side-nav row sinks less;
   - a control that is switched off (`aria-disabled`) gives a small shake when pressed;
   - a checkbox sinks under the finger;
   - a refused field (`aria-invalid`) shakes once, so the eye finds it.
2. **The kit's overlays are tuned:** toasts rise and grow in over 260 ms, an error or warning
   toast gets a coloured edge, and the confirm dialog fades, rises and grows over 200 ms. An
   order's progress bar slides to its new step.
3. **Never animated:** page loads, scrolling, keyboard shortcuts and the command palette. These
   happen hundreds of times a day. Reduced motion turns every transition off, as before (`shared.css`).

### Sound: rare, soft, meaningful

4. **The library is SND, "piano" kit** (snd.dev, sound design by Ayako Taniguchi). Its sounds may
   be used free of charge, commercially or not, and copyright stays with the sound designer. Eight
   sounds are cut from the kit's sprite into `public/admin/sounds/*.mp3` (mono, 96 kb/s, about
   100 KB together): success, caution, celebration, toggle-on, toggle-off, open, close, disabled
   (a ninth, notification, came with CON-350: see Consequences).
   They are served from the site itself: no outside call.
5. **When they play** (`lib/admin/sound.ts`, `components/admin/SoundEffects.tsx`):
   - a toast: success, or caution when it is an error or a warning. Failure toasts now use
     `toast.error` and partial results use `toast.warning`, so a refusal never chimes;
   - a sheet opens or closes (`Sheet.tsx`);
   - a switch is turned on or off; a control that is switched off is pressed;
   - **the celebration** marks two moments only: an order moved to "Livrée", and a payment that
     clears what is left to pay.
   Nothing plays on typing, hovering, moving between pages or selecting rows.
6. **Manners:** nothing loads or plays before the first click or key press. The eight files are
   fetched when the page is idle after that. No sound plays in a hidden tab. A stronger sound
   within 300 ms wins over a lesser one (`mayPlay`), so a moment never sounds twice. The level sits
   under the system's own sounds.
7. **Off switch per device:** "Sons : Activés / Coupés", in the account menu on a desk and on the
   Menu page on a phone. The choice is kept in localStorage, not the profile: the same person may
   want sound on the atelier's computer and silence on their phone.

## Consequences

- The motion spec in `docs/specs/2026-11-18-admin-design.md` points here.
- A new failure toast must use `toast.error` (the kit's `toast.tsx` says so). Otherwise it plays the success sound.
- Phone alerts are the live notifications (CON-350, 2026-12-20). When one arrives, the service
  worker (`public/admin-sw.js`) shows it and also tells every open admin tab, and `SoundEffects`
  plays the kit's `notification` sound, cut from the same sprite (`assets/sounds/sprite/02` in
  github.com/snd-lib/snd-lib, 11.0 s to 14.0 s). Only alerts that arrive while a tab is open are
  heard, never ones from before it opened; the usual rules apply (sounds on, tab shown). It needs
  phone alerts switched on for that device in Notifications. The set is now nine files, about 140 KB.
- To change a sound, cut it from the same kit, so the set stays one voice. Measure its level with
  `ffmpeg -af volumedetect` and set its `GAIN` near the others (about -24 dB mean).
