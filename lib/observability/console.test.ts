import * as Sentry from "@sentry/node";
import { afterAll, describe, expect, it } from "vitest";
import { sentryOptions } from "./sentry";

// CON-222: the server's console.error must reach Sentry as an event, scrubbed, the way
// instrumentation.ts sets it up. Nothing leaves: beforeSend keeps the event and drops it.
describe("server console.error becomes a Sentry event", () => {
  const seen: Sentry.Event[] = [];
  const opts = sentryOptions("http://key@127.0.0.1:9/0", "test", undefined);
  Sentry.init({
    ...opts,
    tracesSampleRate: 0,
    integrations: (defaults) => [...defaults, Sentry.captureConsoleIntegration({ levels: ["error"] })],
    beforeSend: (e) => { seen.push(opts.beforeSend(e)); return null; },
  });
  afterAll(() => Sentry.close());

  it("sends an error line, with the client's phone and e-mail hidden", async () => {
    // built at run time, as real client data is: the source line in the stack trace holds only code
    const who = ["WEB-123", "06" + "12345678", "a" + "@b.ma"].join(" ");
    console.error("[cmi/boutique] payment not recorded, refused:", who);
    await Sentry.flush(1000);
    const e = seen.find((x) => JSON.stringify(x).includes("payment not recorded"));
    expect(e).toBeDefined();
    expect(e!.level).toBe("error");
    const text = JSON.stringify(e);
    expect(text).not.toContain("0612345678");
    expect(text).not.toContain("a@b.ma");
  });

  it("does not send a plain log line", async () => {
    console.warn("just a warning");
    await Sentry.flush(1000);
    expect(seen.some((x) => JSON.stringify(x).includes("just a warning"))).toBe(false);
  });
});
