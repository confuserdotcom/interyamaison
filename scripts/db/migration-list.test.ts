import { describe, expect, it } from "vitest";
import { cliError, compareDrift, listArgs, parseMigrationList } from "./migration-list.mjs";

// Captured 2026-12-22 from Supabase CLI v3.2.0, `migration list --remote=<live ref>`
// (read-only), cut to three rows. stdout holds only this one line; the "Target: ..."
// and update notices go to stderr.
const V3_JSON =
  '{"migrations":[{"local":"20261118000001","remote":"20261118000001","time":"2026-11-18 00:00:01"},' +
  '{"local":"20261118000002","remote":"20261118000002","time":"2026-11-18 00:00:02"},' +
  '{"local":"20261231000087","remote":"20261231000087","time":"20261231000087"}]}\n';

// Same CLI, one file not yet pushed and one version only the target has.
const V3_DRIFT =
  '{"migrations":[{"local":"20261118000001","remote":"20261118000001","time":"2026-11-18 00:00:01"},' +
  '{"local":"20261231000087","remote":"","time":"2026-12-31 00:00:87"},' +
  '{"local":"","remote":"20261231000099","time":"2026-12-31 00:00:99"}]}\n';

// Captured from CLI v3.2.0: bare `--remote` in a checkout that is not linked.
const V3_ERROR =
  '{"_tag":"Error","error":{"code":"ProjectRefNotLinkedError","message":"Cannot find project ref. Have you run supabase link?"}}\n';

// The table CLI v2 printed, which the first version of the script read (CON-54).
const V2_TABLE = `
Connecting to remote database...


   Local          | Remote         | Time (UTC)
  ----------------|----------------|---------------------
   20261118000001 | 20261118000001 | 2026-11-18 00:00:01
   20261231000087 |                | 2026-12-31 00:00:87
                  | 20261231000099 | 2026-12-31 00:00:99

`;

// The boxed variant some CLI builds drew.
const BOXED = `
│ LOCAL          │ REMOTE         │ TIME (UTC)          │
├────────────────┼────────────────┼─────────────────────┤
│ 20261118000001 │ 20261118000001 │ 2026-11-18 00:00:01 │
│ 20261231000087 │ -              │ 2026-12-31 00:00:87 │
`;

const FILES = ["20261118000001_init.sql", "20261231000087_reviews.sql", "README.md"];

describe("parseMigrationList", () => {
  it("reads CLI v3 JSON", () => {
    expect(parseMigrationList(V3_JSON)).toEqual([
      { version: "20261118000001", local: true, remote: true },
      { version: "20261118000002", local: true, remote: true },
      { version: "20261231000087", local: true, remote: true },
    ]);
  });

  it("reads an empty string as 'not there' in CLI v3 JSON", () => {
    expect(parseMigrationList(V3_DRIFT)).toEqual([
      { version: "20261118000001", local: true, remote: true },
      { version: "20261231000087", local: true, remote: false },
      { version: "20261231000099", local: false, remote: true },
    ]);
  });

  it("reads JSON with noise around it, and pretty-printed JSON", () => {
    const noisy = "npm notice run supabase\n" + V3_JSON + "A new version of Supabase CLI is available\n";
    expect(parseMigrationList(noisy)).toHaveLength(3);
    const pretty = JSON.stringify(JSON.parse(V3_DRIFT), null, 2);
    expect(parseMigrationList(pretty)).toEqual(parseMigrationList(V3_DRIFT));
  });

  it("still reads the CLI v2 table, including a row only the target has", () => {
    expect(parseMigrationList(V2_TABLE)).toEqual([
      { version: "20261118000001", local: true, remote: true },
      { version: "20261231000087", local: true, remote: false },
      { version: "20261231000099", local: false, remote: true },
    ]);
  });

  it("reads the boxed table and its '-' placeholder", () => {
    expect(parseMigrationList(BOXED)).toEqual([
      { version: "20261118000001", local: true, remote: true },
      { version: "20261231000087", local: true, remote: false },
    ]);
  });

  it("throws the CLI's own error instead of reading it as 0 applied", () => {
    expect(() => parseMigrationList(V3_ERROR)).toThrow(/ProjectRefNotLinkedError: Cannot find project ref/);
  });

  it("returns nothing for output it does not know, so the caller stops", () => {
    expect(parseMigrationList("Initialising login role...\n")).toEqual([]);
    expect(parseMigrationList("")).toEqual([]);
  });
});

describe("cliError", () => {
  it("finds the CLI v3 error object, and nothing in a good list", () => {
    expect(cliError("npm notice\n" + V3_ERROR)).toBe(
      "ProjectRefNotLinkedError: Cannot find project ref. Have you run supabase link?",
    );
    expect(cliError(V3_JSON)).toBeNull();
  });
});

describe("compareDrift", () => {
  it("counts a target in line with main", () => {
    const rows = parseMigrationList(V3_JSON).filter((r) => r.version !== "20261118000002");
    expect(compareDrift(FILES, rows)).toEqual({
      localCount: 2,
      appliedCount: 2,
      missingOnTarget: [],
      targetOnly: [],
    });
  });

  it("lists what a push would add and what main does not have", () => {
    expect(compareDrift(FILES, parseMigrationList(V3_DRIFT))).toEqual({
      localCount: 2,
      appliedCount: 2,
      missingOnTarget: ["20261231000087_reviews.sql"],
      targetOnly: ["20261231000099"],
    });
  });
});

describe("listArgs", () => {
  it("passes a bare --remote as bare (CLI v3 rejects --remote=)", () => {
    expect(listArgs("--remote")).toEqual(["migration", "list", "--workdir", ".", "--output-format", "json", "--remote"]);
  });

  it("passes a ref through", () => {
    expect(listArgs("--remote=bsbenywrlxxrfmuewcfw").at(-1)).toBe("--remote=bsbenywrlxxrfmuewcfw");
  });

  it("targets the local stack by URL without --remote", () => {
    expect(listArgs(undefined, "postgresql://postgres:postgres@127.0.0.1:53322/postgres").slice(-2)).toEqual([
      "--db-url",
      "postgresql://postgres:postgres@127.0.0.1:53322/postgres",
    ]);
  });

  it("points --workdir at the repo root, not supabase/", () => {
    const a = listArgs("--remote");
    expect(a[a.indexOf("--workdir") + 1]).toBe(".");
  });
});
