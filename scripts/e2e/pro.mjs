// Phase 10: the professional project form. A hotel fills the Professionnels page, picks a cutting
// file and a photo (and a file that is refused), sends; the request lands in the inbox as "pro",
// the client is tagged pro, and the request page shows the brief and what was read in each file.
// Local build, local database:
//   npm run db:seed-users && node scripts/e2e/pro.mjs http://localhost:3187 390 844
import { supabaseStatus } from "../db/local-status.mjs";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { createClient } from "@supabase/supabase-js";
import { checker, open, sleep } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };

// ---- the files a client would pick: a DXF drawn in cm, a real PNG photo, and two that are refused
const dir = mkdtempSync(join(tmpdir(), "pro-e2e-"));
const dxf = [
  "999", "made by hand", "0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "5", "0", "ENDSEC",
  "0", "SECTION", "2", "ENTITIES",
  "0", "LWPOLYLINE", "90", "4", "70", "1", "10", "0", "20", "0", "10", "60", "20", "0", "10", "60", "20", "90", "10", "0", "20", "90",
  "0", "CIRCLE", "10", "30", "20", "45", "40", "10",
  "0", "LINE", "10", "5", "20", "5", "11", "20", "21", "5",
  "0", "TEXT", "10", "5", "20", "80", "1", "Riad",
  "0", "ENDSEC", "0", "EOF",
].join("\n");
writeFileSync(join(dir, "Panneau hall.dxf"), dxf);
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
const chunk = (type, data) => {
  const t = Buffer.concat([Buffer.from(type), data]);
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(t));
  return Buffer.concat([len, t, sum]);
};
const png = (() => {
  const W = 40, H = 30, raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) raw.set([180, 140 + y, 90 + x], y * (W * 3 + 1) + 1 + x * 3);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
})();
writeFileSync(join(dir, "hall.png"), png);
writeFileSync(join(dir, "job.gcode"), "G21\nG0 X0 Y0\n");
writeFileSync(join(dir, "fake.pdf"), "not a pdf at all");

const screen = async (b, name, scope = "main") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} button, ${scope} a.btn, ${scope} label.btn, ${scope} input:not([type=hidden]):not([type=file]):not([name=website]), ${scope} select`)})]
    .filter((e) => e.offsetParent).map((e) => [e, e.type === "checkbox" || e.type === "radio" ? e.closest("label") ?? e : e])
    .filter(([, t]) => t.getBoundingClientRect().height < 44).map(([e]) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};
const pick = async (b, names) => {
  const { root } = await b.send("DOM.getDocument", { depth: -1, pierce: true });
  const { nodeId } = await b.send("DOM.querySelector", { nodeId: root.nodeId, selector: "[data-pro-form] input[type=file]" });
  if (!nodeId) return false;
  await b.send("DOM.setFileInputFiles", { nodeId, files: names.map((n) => join(dir, n)) });
  await sleep(500);
  return true;
};
const listed = (b) => b.ev(`[...document.querySelectorAll('[data-file-list] .file-list__name')].map((e) => e.textContent)`);

// ---- the public page: the head button leads to the form
const b = await open(w, h);
await b.go(`${base}/fr/professionnels`);
check(await b.wait("!!document.querySelector('[data-pro-form]')"), `${tag} pros: the project form is on the page`);
check(await b.ev(`document.querySelector('.pg-head a[href="#devis"]') !== null`), `${tag} pros: the head button points at the form`);
await b.click('.pg-head a[href="#devis"]');
await sleep(800);
check(await b.ev(`(() => { const r = document.getElementById('devis').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; })()`), `${tag} pros: the button scrolls to the form`);
await screen(b, "pro form", "[data-pro-form]");

// sent empty: name, phone, business and message are marked
// (wait past MIN_OPEN_MS first: a send in the first seconds is taken for a robot and silently "succeeds")
await sleep(3000);
await b.click("[data-pro-form] button[type=submit]");
check(await b.wait(`!!document.querySelector('[data-pro-form] select[name=business][aria-invalid=true]')`), `${tag} pros: no business type, the field is marked`);
check(await b.ev(`!!document.querySelector('[data-pro-form] textarea[name=message][aria-invalid=true]')`), `${tag} pros: no message, the field is marked`);

// files: a G-code and a text file are refused at once; the DXF and the photo are listed
check(await pick(b, ["job.gcode"]), `${tag} pros: the file picker takes files`);
check(await b.wait(`/job\\.gcode/.test(document.querySelector('[data-pro-form] .field-files .form-error')?.textContent ?? '')`), `${tag} pros: a G-code file is refused before sending`);
check((await listed(b)).length === 0, `${tag} pros: the refused file is not listed`);
await pick(b, ["Panneau hall.dxf", "hall.png", "fake.pdf"]);
check(JSON.stringify(await listed(b)) === JSON.stringify(["Panneau hall.dxf", "hall.png", "fake.pdf"]), `${tag} pros: three files are listed (${await listed(b)})`);
await b.click('[data-file-list] button[aria-label="Retirer hall.png"]');
check(JSON.stringify(await listed(b)) === JSON.stringify(["Panneau hall.dxf", "fake.pdf"]), `${tag} pros: the remove button takes one file off`);
await pick(b, ["hall.png"]);
check((await listed(b)).length === 3, `${tag} pros: the photo is back`);
await screen(b, "pro form with files", "[data-pro-form]");

// the rest, the way a person types it
const tail = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const phone = `06${tail}`;
const company = `Riad Zitoun ${tail}`;
await b.fill('[data-pro-form] input[name="name"]', "Karim Haddou");
await b.fill('[data-pro-form] input[name="phone"]', phone);
await b.fill('[data-pro-form] input[name="email"]', `karim.${tail}@example.com`);
await b.fill('[data-pro-form] input[name="city"]', "Marrakech");
await b.fill('[data-pro-form] input[name="company"]', company);
await b.ev(`(() => { const s = document.querySelector('[data-pro-form] select[name=business]'); s.value = "hotel"; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
await b.fill('[data-pro-form] input[name="pieces"]', "24");
await b.ev(`document.querySelector('[data-pro-form] select[name=deadline]').value = "quarter"`);
await b.ev(`document.querySelector('[data-pro-form] select[name=budget]').value = "50to150"`);
await b.fill('[data-pro-form] textarea[name="message"]', "24 miroirs pour les chambres, cadre laiton, et un panneau découpé pour le hall.");
await b.tick('[data-pro-form] input[name="consent"]');
await b.click("[data-pro-form] button[type=submit]");
check(await b.wait("!!document.querySelector('[data-request-sent]')", 30000), `${tag} pros: the request is sent with its files`);
const number = await b.ev("document.querySelector('[data-request-sent]')?.dataset.requestSent");
check(/^D-\d{4}-\d{4,}$/.test(number ?? ""), `${tag} pros: the client sees a request number (${number})`);
await screen(b, "pro sent", "[data-request-sent]");
b.close();

// ---- the database: source pro, client tagged pro, the brief, the files read after the answer
const r = ok(await svc.from("requests").select("id, source, brief, topic, clients(kind, name)").eq("number", number).single());
check(r.source === "pro", `${tag} db: the request comes from the pro form`);
check(r.clients?.kind === "pro", `${tag} db: the new client is tagged pro`);
check(r.brief?.business === "hotel" && r.brief?.company === company && r.brief?.pieces === 24 && r.brief?.deadline === "quarter" && r.brief?.budget === "50to150", `${tag} db: the brief is kept (${JSON.stringify(r.brief)})`);
check(r.topic === "Projet professionnel", `${tag} db: the topic is in French for the team`);
let files = [];
for (let t = 0; t < 40 && files.length < 2; t++) { await sleep(500); files = ok(await svc.from("request_files").select("name, kind, size, checks, path").eq("request_id", r.id).order("path")); }
check(files.length === 2, `${tag} db: two files are kept, the fake PDF is dropped (${files.map((f) => f.name)})`);
const d = files.find((f) => f.kind === "dxf"), p = files.find((f) => f.kind === "image");
check(d?.name === "Panneau hall.dxf" && d.checks?.w_mm === 600 && d.checks?.h_mm === 900 && d.checks?.units === "cm", `${tag} db: the DXF is read in cm, 600 × 900 mm (${JSON.stringify(d?.checks)})`);
check(d?.checks?.open === 1 && d.checks.warnings.includes("open_contours") && d.checks.warnings.includes("text"), `${tag} db: the stray line and the text are flagged`);
check(p?.size === png.length && p.checks === null, `${tag} db: the photo is kept as sent`);
const gone = await svc.storage.from("request-files").list(files[0].path.split("/").slice(0, -1).join("/"));
check(!gone.data?.some((o) => o.name.endsWith(".pdf")), `${tag} storage: the fake PDF is deleted`);

// ---- the team: the request page shows the brief and the files
const login = async (who) => {
  const s = await open(w, h);
  await s.go(`${base}/admin/login`);
  await s.fill('input[name="email"]', who.email);
  await s.fill('input[name="password"]', who.password);
  await s.click("[data-login]");
  await s.wait("!location.pathname.startsWith('/admin/login')");
  if (who.totpSecret) {
    await s.fill('input[name="code"]', await freshCode(who.totpSecret));
    await s.click("[data-verify]");
    await s.wait("location.pathname === '/admin'");
  }
  return s;
};
const s = await login(team.staff);
await s.go(`${base}/admin/requests/${number}`);
check(await s.wait("!!document.querySelector('[data-brief]')"), `${tag} admin: the project card is there`);
const brief = await s.ev("document.querySelector('[data-brief]').innerText");
check(brief.includes(company) && /Hôtel ou riad/.test(brief) && brief.includes("24") && /1 à 3 mois/.test(brief) && /50 000 à 150 000/.test(brief), `${tag} admin: the brief reads in French (${brief.replace(/\s+/g, " ")})`);
check(await s.ev("document.querySelector('[data-files]')?.dataset.files") === "2", `${tag} admin: two files listed`);
check(await s.ev("document.querySelector('[data-dxf-preview] path')?.getAttribute('d')?.startsWith('M') === true"), `${tag} admin: the DXF is drawn`);
check(await s.ev("document.querySelector('[data-size-mm]')?.dataset.sizeMm") === "600x900", `${tag} admin: the DXF size is shown`);
check(await s.ev("document.querySelector('[data-file-kind=dxf] [data-warnings]')?.dataset.warnings.includes('open_contours')"), `${tag} admin: the open contour is flagged`);
// the picture loads when it comes into view, which on a phone is below the first screen
await s.ev("document.querySelector('[data-file-kind=image] img')?.scrollIntoView({ block: 'center', behavior: 'instant' })");
check(await s.wait("document.querySelector('[data-file-kind=image] img')?.complete && document.querySelector('[data-file-kind=image] img').naturalWidth === 40", 20000), `${tag} admin: the photo shows`);
// storage is another origin: the browser hides its content-disposition, so read the name off the link
const dl = await s.ev(`(() => { const href = document.querySelector('[data-file-kind=dxf] [data-file-download]').href;
  return fetch(href).then(async (r) => ({ status: r.status, name: new URL(href).searchParams.get('download'), head: (await r.text()).slice(0, 20) })); })()`);
check(dl?.status === 200 && dl.name === "Panneau hall.dxf" && dl.head.startsWith("999"), `${tag} admin: the DXF downloads with its name (${JSON.stringify(dl)})`);
check(/Professionnels/.test(await s.ev("document.querySelector('.timeline').innerText")), `${tag} admin: the timeline says where it came from`);
await screen(s, "admin request with files", "main");
s.close();

process.exit(done() ? 1 : 0);
