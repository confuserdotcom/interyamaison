/**
 * The admin's shared kit (ADR 0004, docs/specs/2026-12-03-admin-redesign.md). Thin Interya
 * wrappers over Astryx that bake in the redesign's rules, so every page gets them for free.
 * For anything not here, use Astryx directly: `npx astryx component <Name>` prints its props.
 *
 * Form controls (CON-83) are UI SDK behaviour with Interya's look: FormField, NumberField,
 * SelectField, ConfirmDialog, and `toast()` (AdminProviders mounts the <Toaster />).
 * Say what happened in a few words; add an Undo action to the toast when it can be undone.
 */
export { ConfirmDialog } from "./ConfirmDialog";
export { FormField } from "./FormField";
export { NumberField, UNIT } from "./NumberField";
export { SelectField, type SelectOption } from "./SelectField";
export { toast, Toaster } from "./toast";
export { ActionMenu, type ActionMenuItem } from "./ActionMenu";
export { DataList, type ListTab } from "./DataList";
export { ListSkeleton } from "./ListSkeleton";
export { MotionList } from "./MotionList";
export { PageHeader, type Crumb } from "./PageHeader";
export { SelectBox, SelectionBar, useSelection, type RowSelect } from "./selection";
export { Sheet } from "./Sheet";
export { StatusStepper } from "./StatusStepper";
export { StickyAction } from "./StickyAction";
export { cardLook, checkLook, chipLook, chipRowLook, dangerLook, fieldLook, legendLook, linkLook, metaLook, primaryLook, quietLook } from "./looks";
export { ChoiceCards, choiceCardLook, choiceCardWithHintLook, choiceGridLook, type CardChoice } from "./choice-cards";
export { FormSection, SaveBar } from "./FormSection";
export { MoneyInput, RowCell, RowTable, SwatchInput, invalidLook, type RowColumn } from "./RowTable";
export { SubNav, type SubNavItem } from "./SubNav";
export { openKeys, useListKeys } from "./useListKeys";
export { OfflineBanner, RecordFact, RecordLayout, WhatsAppIcon, type RecordAction } from "./RecordLayout";
export { InlineInput, InlineSelect } from "./InlineField";
export { useInlineSave, type InlineSaveOptions, type SaveReply } from "./useInlineSave";
export { DRAFT_PAUSE_MS, useDraftSave, type DraftPhase, type DraftReply } from "./useDraftSave";
export { SplitView, useNarrowList, usePane, useSplit } from "./SplitView";
export { FirstRun } from "./FirstRun";
