# 0031. The page's main photo is a plain <img>, so React holds the page change until it is there

- Status: Accepted
- Date: 2026-12-21
- Decided by: the owner's plan "premium, fast, real" (smooth arrivals), on measurements
- Linear: CON-364

## Context

When a visitor clicks into the catalogue or a product, the page fade (`PageFade`) ran while the new page's main photo was still loading, so the fade showed an empty banner and the photo snapped in afterwards. The question was whether React's `<ViewTransition>` can wait for that photo, and how.

What React 19.3 does (react-dom `maySuspendCommit`, `waitForCommitToBeReady`): in a transition (Next's navigations are transitions), React holds the commit, and so the fade, for every `<img>` in the new tree that is not lazy and has **no `onLoad` handler**, until it is decoded. If React expects the photo within about half a second (its byte estimate against the measured bandwidth), it waits up to 800 ms; otherwise it waits 50 ms. The cap is React's, and it adapts to the connection.

`next/image` always puts an `onLoad` handler on its `<img>`, so none of our photos qualified.

## Options

1. **Our own hold:** a `decode()` race against 150 ms, wired into `PageFade` with a new mechanism and new state. It's more code and a second clock next to React's.
2. **Let React do it:** render the page's main photo (`Pic` with `priority`) as a plain `<img>` built from `next/image`'s `getImageProps` (same sizes, formats and quality), with no `onLoad`. Add React's `preload()`, so a first load keeps its high-priority preload in the head.
3. **Nothing.** The banner stays empty during the fade on a slow photo.

## Decision

Option 2. Only the main photo (`priority`) changes; every other photo stays `next/image`. React's adaptive wait replaces the fixed 150 ms cap that the plan asked for: on a slow connection React waits only 50 ms, so a click never feels stuck.

Measured with `scripts/perf/arrival.mjs`: 3 routes × 1440/390 × as is and with a 4× slower CPU on 4G.
- **Before:** the photo was ready when the fade started in 7 of 12 runs.
- **After:** 10 of 12, with no later page change (click to address change about the same).
- **The two misses:** the slow-CPU category route, where React chose the 50 ms wait.

The first-load preload is unchanged (`<link rel="preload" as="image" fetchPriority="high" imageSrcSet>` in the head).

## Consequences

- The main photo keeps `next/image`'s output (srcset, sizes, quality 78), and loses only `next/image`'s client-side state, which `Pic` never used.
- A future `onLoad` on a main photo would silently switch the hold off. The comment in `Pic.tsx` says so.
- CON-366 (start the download on touch or hover) makes the hold rarer still: the photo is often already there.
