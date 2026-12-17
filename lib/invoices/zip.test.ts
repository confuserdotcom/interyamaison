import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { crc32, zip } from "./zip";

/**
 * The tools this test leans on are not the same on every machine: `unzip` is unix-only,
 * and Python is `python3` on unix but usually `python` (or `py`) on Windows. Worse, Windows
 * ships a `python3.exe` stub that only prints "Python was not found" — it exists on PATH but
 * is not Python. So probe for a tool that actually does the job, not one that merely runs.
 */
function findPython(): string | null {
  for (const name of ["python3", "python", "py"]) {
    try {
      execFileSync(name, ["-c", "import sys, zipfile"], { stdio: "ignore" });
      return name; // exit 0 means it is a real interpreter
    } catch {
      // not this one; try the next candidate
    }
  }
  return null;
}

function hasUnzip(): boolean {
  try {
    execFileSync("unzip", ["-v"], { stdio: "ignore" });
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code !== "ENOENT"; // ENOENT = no unzip on this machine
  }
}

describe("zip", () => {
  test("crc32 matches the known value", () => {
    expect(crc32(Buffer.from("123456789"))).toBe(0xcbf43926);
  });

  // starts up to six programs (Python, unzip): about 1 s alone on Windows, over 5 s on a busy machine
  test("unzip reads back every file, names with accents included", () => {
    const files = [
      { name: "F-2027-0001.pdf", data: Buffer.from("%PDF-1.4 un") },
      { name: "Récapitulatif.csv", data: Buffer.from("a;b\n1;2\n") },
      { name: "vide.txt", data: new Uint8Array() },
    ];
    const dir = mkdtempSync(path.join(tmpdir(), "zip-"));
    const file = path.join(dir, "t.zip");
    writeFileSync(file, zip(files));

    const python = findPython();
    expect(python, "no Python interpreter found on PATH").not.toBeNull();
    if (python === null) throw new Error("no Python interpreter found on PATH"); // narrows for TS

    if (hasUnzip()) {
      // `unzip -t` checks every CRC
      expect(execFileSync("unzip", ["-t", file]).toString()).toMatch(/No errors detected/);
    } else {
      // No unzip on this machine (Windows): Python's testzip() checks every CRC instead.
      const bad = execFileSync(python, ["-I", "-c",
        "import json,sys,zipfile;print(json.dumps(zipfile.ZipFile(sys.argv[1]).testzip()))", file]).toString().trim();
      expect(bad).toBe("null");
    }

    // Python's zipfile honours the UTF-8 name flag (macOS unzip doesn't)
    const read = JSON.parse(execFileSync(python!, ["-I", "-c",
      "import json,sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);print(json.dumps({n:z.read(n).hex() for n in z.namelist()}))", file]).toString());
    expect(read).toEqual(Object.fromEntries(files.map((f) => [f.name, Buffer.from(f.data).toString("hex")])));
  }, 30_000);
});