# 0005. UI SDK for control behaviour and an agent bridge in the admin

- Status: Accepted
- Date: 2026-12-03
- Decided by: the owner (asked for UI SDK by name on 2026-12-03: "install it, implement it for the components and their behaviour"; this counts as the yes for adding a dependency)
- Linear: CON-46

## Context

ADR 0004 put the admin on Tailwind 4, Astryx, Bklit and motion. Two gaps remain:

- **Behaviour.** Astryx gives a finished look, but the admin's own controls (the phone bar, filter chips, segmented switches, list selection) are hand-written. Each one re-does focus, keyboard and ARIA, and each does it a little differently.
- **Agents.** Every check an agent makes today goes through screenshots or DOM probes (`scripts/e2e/*.mjs`, `.peek.mjs`). That is slow, and it breaks when markup changes.

UI SDK (ui-sdk.dev, Vercel Labs, `@ui-sdk/core` and `@ui-sdk/react`) offers:

- headless behaviours (tabs, menu, select, combobox, dialog, drawer, toast, segmented control, and about 50 more) with keyboard and ARIA done;
- an agent bridge. `createAgent().snapshot()` lists every UI SDK control on the page with its label, state and allowed actions. `act()` drives those controls through the same API a person's input goes through. Controls marked `data-agent-confirm` are refused unless a person approves.

Facts checked on npm on 2026-12-03: version 0.1.0-beta.24, licence Apache-2.0, no runtime dependencies, peers react and react-dom >=19 (we have 19). It is a **beta**, and its APIs may change.

## Options

1. **No UI SDK.** Good: nothing new. Bad: hand-written behaviour stays uneven, and agents keep testing by screenshot.
2. **Replace Astryx with UI SDK everywhere.** Good: one library. Bad: UI SDK is unstyled, so we would rebuild the look Astryx already gives (shell, navigation, theme), and throw away CON-39 and CON-40.
3. **Split by layer. Astryx for the frame and the look, UI SDK for interactive controls and the agent bridge.** Good: each library does what it is best at, and agents can read every control we build. Bad: two component sources, and a rule is needed for which one to use.

## Decision

Option 3.

- **Astryx keeps** the frame (AppShell, SideNav, TopNav), the theme and its tokens, and display pieces (Badge, Avatar, Kbd). It also keeps its CommandPalette until a UI SDK Command proves as good.
- **UI SDK owns new interactive controls**: tabs and segmented switches, menus, selects, comboboxes, fields, dialogs and drawers, toasts. They live in `components/admin/ui/`, are styled with Tailwind on Astryx's CSS variables (`--color-*`), and animate with the motion rules of ADR 0004. When an area PR (CON-41 to CON-43) touches a screen, its controls move to this kit.
- **The bridge** (`app/admin/(app)/AgentBridge.tsx`) runs in development and in Vercel preview, and never in production. In a production build its code sits in a lazy chunk that is never fetched, and `window.agent` stays undefined (checked with `next start`). It sets `window.agent` for e2e scripts and for agents driving a browser. It refuses any action on a control marked `data-agent-confirm`. Every control that writes data, sends a message or touches money carries that mark.
- **Versions are pinned exactly** (no `^`), because the package is a beta.

## Consequences

- Easier: e2e scripts and agents read `window.agent.snapshot()` instead of taking screenshots (helper: `scripts/e2e/agent.mjs`). Keyboard and ARIA behaviour is the same on every control.
- Harder: two component sources. The rule above, and the kit in `components/admin/ui/`, keep that in check. A beta upgrade can break the kit, so read the changelog (ui-sdk.dev/docs/core/changelog) and run the admin e2e tests before any bump.
- Risk: the bridge exposes actions in the browser. That is why it is off in production, and why it refuses `data-agent-confirm` controls even in preview.
- To undo: delete `components/admin/ui/` and swap its controls for Astryx ones, remove `AgentBridge` from the admin layout and `scripts/e2e/agent.mjs`, and uninstall both packages.
