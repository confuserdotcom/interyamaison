import { describe, expect, it } from "vitest";
import { assistantOpen } from "./admin/assistant/access";
import { BUSINESS } from "./business";
import { LEGAL_UPDATED, assistantFor, audienceFor, formFor, legalDocIds, legalDocs, processorsFor } from "./legal";
import { locales } from "./site";

describe("legal pages", () => {
  it("exist in every language with the same sections", () => {
    for (const id of legalDocIds) {
      const counts = locales.map((l) => legalDocs[l][id].sections.map((s) => s.p.length));
      for (const c of counts) expect(c).toEqual(counts[0]);
    }
  });

  it("have no empty text and no leftover placeholders", () => {
    for (const l of locales) {
      for (const id of legalDocIds) {
        const d = legalDocs[l][id];
        const text = [d.title, d.h1, d.lede, ...d.sections.flatMap((s) => [s.h, ...s.p])];
        for (const t of text) {
          expect(t.trim()).not.toBe("");
          expect(t).not.toMatch(/null|undefined|TODO|XXX|à compléter|\[.*\]/i);
        }
      }
    }
  });

  it("give the real contact details", () => {
    for (const l of locales) {
      const notice = JSON.stringify(legalDocs[l]["mentions-legales"]);
      expect(notice).toContain(BUSINESS.email);
      for (const n of BUSINESS.phones) expect(notice).toContain(n);
      if (BUSINESS.street) expect(notice).toContain(BUSINESS.street);
    }
  });

  it("carry a valid update date", () => {
    expect(Number.isNaN(Date.parse(LEGAL_UPDATED))).toBe(false);
  });
});

describe("services named in the privacy policy", () => {
  it("name the error reporting service only when it is switched on, in both languages", () => {
    const off = processorsFor({});
    const on = processorsFor({ NEXT_PUBLIC_SENTRY_DSN: "https://key@o1.ingest.sentry.io/1" });
    for (const l of locales) {
      expect(off[l].some((p) => p.includes("Sentry"))).toBe(false);
      expect(on[l].filter((p) => p.includes("Sentry"))).toHaveLength(1);
      expect(on[l]).toHaveLength(off[l].length + 1);
    }
  });
  it("names PostHog, and says how it counts without cookies, only once its key is set", () => {
    const env = { NEXT_PUBLIC_POSTHOG_KEY: "phc_x" };
    for (const l of locales) {
      expect(processorsFor({})[l].some((p) => p.includes("PostHog"))).toBe(false);
      expect(processorsFor(env)[l].filter((p) => p.includes("PostHog"))).toHaveLength(1);
      expect(audienceFor({})[l]).toEqual([]);
    }
    expect(audienceFor(env).fr.join(" ")).toMatch(/Aucun cookie/);
    expect(audienceFor(env).en.join(" ")).toMatch(/No cookie/);
  });
  it("says what the team's assistant sends, and for how long it is kept, exactly when someone has it (CON-343)", () => {
    for (const key of [undefined, " ", "k"]) for (const to of [undefined, "", "yes", "owner", " team "]) {
      const env = { ANTHROPIC_API_KEY: key, ASSISTANT_OPEN_TO: to };
      for (const l of locales) expect(assistantFor(env)[l].length > 0, JSON.stringify(env)).toBe(assistantOpen("owner", env));
    }
    const on = assistantFor({ ANTHROPIC_API_KEY: "k", ASSISTANT_OPEN_TO: "owner" });
    expect(on.fr.join(" ")).toMatch(/Anthropic.*30 jours/);
    expect(on.en.join(" ")).toMatch(/Anthropic.*30 days/);
    expect(on.fr).toHaveLength(on.en.length);
  });
  it("says the site keeps requests, and names the database and the mail service, once they are connected", () => {
    const off = { fr: processorsFor({}).fr.join(" "), form: formFor({}).fr };
    expect(off.fr).not.toMatch(/Supabase|Resend/);
    expect(off.form).toMatch(/n’enregistre rien/);
    const env = { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k", RESEND_API_KEY: "re_x", EMAIL_FROM: "a@b.ma" };
    const on = processorsFor(env), form = formFor(env);
    expect(on.fr.join(" ")).toMatch(/Supabase Inc\./);
    expect(on.fr.join(" ")).toMatch(/Resend Inc\./);
    expect(on.en.join(" ")).toMatch(/Supabase Inc\..*Resend Inc\./);
    expect(form.fr).toMatch(/enregistrée dans notre base/);
    expect(form.fr).not.toMatch(/n’enregistre rien/);
    expect(form.en).toMatch(/IP address is not kept/);
  });
});
