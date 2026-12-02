import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { crc32, zip } from "./zip";

describe("zip", () => {
  test("crc32 matches the known value", () => {
    expect(crc32(Buffer.from("123456789"))).toBe(0xcbf43926);
  });

  test("unzip reads back every file, names with accents included", () => {
    const files = [
      { name: "F-2027-0001.pdf", data: Buffer.from("%PDF-1.4 un") },
      { name: "Récapitulatif.csv", data: Buffer.from("a;b\n1;2\n") },
      { name: "vide.txt", data: new Uint8Array() },
    ];
    const dir = mkdtempSync(path.join(tmpdir(), "zip-"));
    const file = path.join(dir, "t.zip");
    writeFileSync(file, zip(files));
    // `unzip -t` checks every CRC; then extract and compare
    expect(execFileSync("unzip", ["-t", file]).toString()).toMatch(/No errors detected/);
    // Python's zipfile honours the UTF-8 name flag (macOS unzip doesn't)
    const read = JSON.parse(execFileSync("python3", ["-I", "-c",
      "import json,sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);print(json.dumps({n:z.read(n).hex() for n in z.namelist()}))", file]).toString());
    expect(read).toEqual(Object.fromEntries(files.map((f) => [f.name, Buffer.from(f.data).toString("hex")])));
  });
});
