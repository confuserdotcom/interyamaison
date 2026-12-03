/**
 * The admin's shared kit (ADR 0004, docs/specs/2026-12-03-admin-redesign.md). Thin Interya
 * wrappers over Astryx that bake in the redesign's rules, so every page gets them for free.
 * For anything not here, use Astryx directly: `npx astryx component <Name>` prints its props.
 *
 * Toasts: `useToast()` from "@astryxdesign/core/Toast" (AdminProviders mounts the viewport).
 * Say what happened in a few words; add an Undo button in `endContent` when it can be undone.
 */
export { ActionMenu, type ActionMenuItem } from "./ActionMenu";
export { DataList, type ListTab } from "./DataList";
export { ListSkeleton } from "./ListSkeleton";
export { MotionList } from "./MotionList";
export { PageHeader, type Crumb } from "./PageHeader";
export { Sheet } from "./Sheet";
export { StatusStepper } from "./StatusStepper";
export { StickyAction } from "./StickyAction";
