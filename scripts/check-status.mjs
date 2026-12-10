// Keeps hand-overs out of the one shared file (CON-107, ADR 0012).
// When every session wrote its note at the top of docs/STATUS.md, every pair of open pull
// requests conflicted there. Now each session adds its own file in docs/status/log/.
// Fails if a dated session note or a "Session log" heading comes back into docs/STATUS.md,
// or if a file in docs/status/log/ is not named <yyyy-mm-dd>-con-<n>[-<k>].md.
import { readdirSync, readFileSync } from "node:fs";

const bad = [];
const status = readFileSync("docs/STATUS.md", "utf8").split("\n");
status.forEach((line, i) => {
  if (/^#{2,3} .*session log/i.test(line) || /^#{2,4} \d{4}-\d{2}-\d{2}/.test(line))
    bad.push(`docs/STATUS.md:${i + 1}: session note; write it as a new file in docs/status/log/ (see TEMPLATE.md there)`);
});
const ok = /^(\d{4}-\d{2}-\d{2}-con-\d+(-\d+)?|2026-12-10-archive|TEMPLATE)\.md$/;
for (const f of readdirSync("docs/status/log"))
  if (!ok.test(f)) bad.push(`docs/status/log/${f}: name it <yyyy-mm-dd>-con-<n>.md (add -2, -3 for a second note the same day)`);

if (bad.length) {
  console.error(bad.join("\n"));
  process.exit(1);
}
