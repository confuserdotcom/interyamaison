import { describe, expect, it } from "vitest";
import { importsOf, studioFiles, touchesStudio } from "./studio-touched.mjs";

describe("importsOf", () => {
  it("finds static, side-effect, re-export and dynamic imports", () => {
    const src = `
      import a from "@/lib/a";
      import { b } from "./b";
      import "../c.css";
      export { d } from "@/lib/d";
      const e = await import("@/lib/e");
      const f = dynamic(() => import("./f"), { ssr: false });
      import type { G } from "@/lib/g";
    `;
    expect(importsOf(src).sort()).toEqual(["../c.css", "./b", "./f", "@/lib/a", "@/lib/d", "@/lib/e", "@/lib/g"].sort());
  });

  it("ignores packages", () => {
    expect(importsOf(`import * as THREE from "three"; import { x } from "@react-three/fiber";`)).toEqual([]);
  });
});

describe("studioFiles", () => {
  // a tiny repo: the entry imports a lib file, which imports another through a relative path
  const tree: Record<string, string> = {
    "components/studio/Studio.tsx": `import { m } from "@/lib/mirror"; import "./parts";`,
    "components/studio/parts/index.tsx": `export const p = 1;`,
    "lib/mirror.ts": `import { s } from "./shape"; import data from "./rooms.json";`,
    "lib/shape.ts": `export const s = 1;`,
    "lib/rooms.json": `{}`,
    "lib/admin.ts": `export const unrelated = 1;`,
  };
  const read = (f: string) => tree[f];
  const exists = (f: string) => f in tree;

  it("follows imports through aliases, relative paths, index files and extensions", () => {
    expect([...studioFiles(["components/studio/Studio.tsx"], read, exists)].sort()).toEqual(
      ["components/studio/Studio.tsx", "components/studio/parts/index.tsx", "lib/mirror.ts", "lib/rooms.json", "lib/shape.ts"].sort(),
    );
  });

  it("leaves out files the studio never imports", () => {
    expect(studioFiles(["components/studio/Studio.tsx"], read, exists).has("lib/admin.ts")).toBe(false);
  });

  it("survives an import cycle", () => {
    const cyc: Record<string, string> = { "lib/a.ts": `import "./b";`, "lib/b.ts": `import "./a";` };
    expect(studioFiles(["lib/a.ts"], (f) => cyc[f], (f) => f in cyc).size).toBe(2);
  });
});

describe("touchesStudio", () => {
  const files = new Set(["components/studio/Studio.tsx", "lib/mirror.ts"]);

  it("is true for a file the studio imports", () => {
    expect(touchesStudio(["docs/x.md", "lib/mirror.ts"], files)).toBe("lib/mirror.ts");
  });

  it("is true for the room sets, their tools, the budget gate itself and the dependencies", () => {
    for (const f of ["public/rooms/salon.glb", "scripts/rooms/pack.mjs", "scripts/e2e/budget.mjs", "package-lock.json", "lib/quality.ts", "scripts/e2e/studio-touched.mjs", ".github/workflows/ci.yml"]) {
      expect(touchesStudio([f], new Set())).toBe(f);
    }
  });

  it("is false for a change elsewhere", () => {
    expect(touchesStudio(["app/[lang]/admin/page.tsx", "lib/admin.ts", "docs/STATUS.md"], files)).toBe(null);
  });
});
