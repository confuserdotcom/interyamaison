import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

// CON-212: the service-role client bypasses row-level security; lint keeps it fenced
const IMPORT = 'import { supabaseService } from "@/lib/supabase/service";\nexport const x = supabaseService;\n';
const DYNAMIC = 'export const x = async () => (await import("@/lib/supabase/service")).supabaseService;\n';
const lint = async (filePath: string, code = IMPORT) => {
  const [r] = await new ESLint().lintText(code, { filePath });
  return r.messages.filter((m) => m.ruleId === "no-restricted-imports" || m.ruleId === "no-restricted-syntax");
};

describe("service-role client fence", () => {
  it("refuses a new import in a page or a library", async () => {
    expect(await lint("app/[lang]/nouveau/page.tsx")).toHaveLength(1);
    expect(await lint("lib/shop/nouveau.ts")).toHaveLength(1);
  }, 30000);
  it("refuses it behind await import() too (CON-223)", async () => {
    expect(await lint("app/actions/request.ts", DYNAMIC)).toHaveLength(1);
    expect(await lint("lib/stock/reserve.ts", DYNAMIC)).toHaveLength(1);
    expect(await lint("lib/server/privileged/stock.ts", DYNAMIC)).toHaveLength(0);
  }, 30000);
  it("allows lib/server/privileged", async () => {
    expect(await lint("lib/server/privileged/readOrder.ts")).toHaveLength(0);
    expect(await lint("lib/server/privileged/orderPage.ts")).toHaveLength(0);
  }, 30000);
  it("has no exceptions left: checkout, card payments and the cron go through lib/server/privileged (CON-223)", async () => {
    expect(await lint("app/[lang]/commande/actions.ts")).toHaveLength(1);
    expect(await lint("app/[lang]/commande/[ref]/page.tsx")).toHaveLength(1);
    expect(await lint("app/api/cmi/boutique/route.ts")).toHaveLength(1);
    expect(await lint("app/api/cron/route.ts")).toHaveLength(1);
  }, 30000);
});
