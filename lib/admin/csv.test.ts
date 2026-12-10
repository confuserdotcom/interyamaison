import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("joins with semicolons (French Excel) and CRLF, with a BOM so accents open right", () => {
    const s = toCsv(["Nom", "Ville"], [["Salma", "Berkane"], ["Karim", "Oujda"]]);
    expect(s).toBe("﻿Nom;Ville\r\nSalma;Berkane\r\nKarim;Oujda\r\n");
  });

  it("quotes a cell holding a separator, a quote or a line break", () => {
    const s = toCsv(["a"], [["x;y"], ['dit "oui"'], ["l1\nl2"]]);
    expect(s).toBe('﻿a\r\n"x;y"\r\n"dit ""oui"""\r\n"l1\nl2"\r\n');
  });

  it("writes nothing for empty cells and numbers as they are", () => {
    expect(toCsv(["a", "b", "c"], [[null, undefined, 3750]])).toBe("﻿a;b;c\r\n;;3750\r\n");
  });

  it("defuses a cell a spreadsheet would run as a formula", () => {
    expect(toCsv(["a"], [["=HYPERLINK(1)"], ["@x"], ["-cmd"], ["\tx"]])).toBe("﻿a\r\n'=HYPERLINK(1)\r\n'@x\r\n'-cmd\r\n'\tx\r\n");
  });

  it("keeps phone numbers and negative amounts as typed", () => {
    expect(toCsv(["a"], [["+212612345678"], ["-120"]])).toBe("﻿a\r\n+212612345678\r\n-120\r\n");
  });
});
