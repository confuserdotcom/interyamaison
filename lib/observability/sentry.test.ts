import { describe, expect, it } from "vitest";
import { scrubEvent } from "./scrub";
import { sentryOptions } from "./sentry";

describe("sentryOptions", () => {
  const o = sentryOptions("https://k@o.ingest.sentry.io/1", "preview", "abc123");

  it("turns off every kind of client data Sentry 11 collects by default", () => {
    expect(o.dataCollection).toMatchObject({
      userInfo: false,
      cookies: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
      databaseQueryData: false,
    });
    expect(o.dataCollection.httpHeaders.response).toBe(false);
    expect(o.dataCollection.httpHeaders.request).toEqual({ allow: ["user-agent", "accept-language", "content-type"] });
  });

  it("scrubs errors and transactions before they leave", () => {
    expect(o.beforeSend).toBe(scrubEvent);
    expect(o.beforeSendTransaction).toBe(scrubEvent);
  });

  it("drops console breadcrumbs except errors, keeps the rest", () => {
    expect(o.beforeBreadcrumb({ category: "console", level: "log", message: "form a@b.co" })).toBeNull();
    expect(o.beforeBreadcrumb({ category: "console", level: "error", message: "x" })).not.toBeNull();
    expect(o.beforeBreadcrumb({ category: "navigation" })).not.toBeNull();
  });

  it("tags the release and the environment", () => {
    expect([o.release, o.environment]).toEqual(["abc123", "preview"]);
  });
});
