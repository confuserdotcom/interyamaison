import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

// CON-212: the service-role client bypasses row-level security; lint keeps it fenced
const IMPORT = 'import { supabaseService } from "@/lib/supabase/service";\nexport const x = supabaseService;\n';
const lint = async (filePath: string) => {
  const [r] = await new ESLint().lintText(IMPORT, { filePath });
  return r.messages.filter((m) => m.ruleId === "no-restricted-imports");
};

describe("service-role client fence", () => {
  it("refuses a new import in a page or a library", async () => {
    expect(await lint("app/[lang]/nouveau/page.tsx")).toHaveLength(1);
    expect(await lint("lib/shop/nouveau.ts")).toHaveLength(1);
  }, 30000);
  it("allows lib/server/privileged and a grandfathered file", async () => {
    expect(await lint("lib/server/privileged/readOrder.ts")).toHaveLength(0);
    expect(await lint("lib/server/privileged/orderPage.ts")).toHaveLength(0);
    expect(await lint("app/[lang]/commande/actions.ts")).toHaveLength(0);
  }, 30000);
  it("refuses the order page, which reads through lib/server/privileged since CON-213", async () => {
    expect(await lint("app/[lang]/commande/[ref]/page.tsx")).toHaveLength(1);
  }, 30000);
});
