// Setup for component tests (components/admin/**/*.test.tsx), which opt in to jsdom with a
// `// @vitest-environment jsdom` line. jsdom lacks popovers and animations that UI SDK uses
// (list from @ui-sdk/core's testing guide). Node-only tests skip all of this.
import { afterEach } from "vitest";

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}

if (typeof document !== "undefined") {
  // development warnings from UI SDK fail the test
  globalThis.__UI_SDK_STRICT__ = true;
  HTMLElement.prototype.showPopover = function () {};
  HTMLElement.prototype.hidePopover = function () {};
  Element.prototype.getAnimations = () => [];
  Element.prototype.scrollIntoView = function () {};
  Element.prototype.checkVisibility = () => true;
  Element.prototype.getClientRects = () => [] as unknown as DOMRectList;
  document.elementFromPoint = () => null;
  document.elementsFromPoint = () => [];
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  document.head.append(Object.assign(document.createElement("style"), { textContent: "[popover] { display: block !important }" }));
  const attach = HTMLElement.prototype.attachInternals;
  HTMLElement.prototype.attachInternals = function () {
    const i = attach.call(this) as unknown as Record<string, unknown>;
    Object.assign(i, { setFormValue() {}, setValidity() {}, checkValidity: () => true, reportValidity: () => true, states: i.states ?? new Set() });
    return i as unknown as ElementInternals;
  };
  await import("@testing-library/jest-dom/vitest");
  const { cleanup } = await import("@testing-library/react");
  afterEach(cleanup);
}
