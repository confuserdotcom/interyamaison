import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/track/send", () => ({ sendStageUpdate: vi.fn() }));
const { COMMANDS } = await import("./registry");

/*
 * Every admin server action either runs a command, so the assistant can do it too, or is named
 * below with its reason (CON-331). The test reads the source: a new action fails here until its
 * author decides which one it is.
 */

/** never commands: the person's own access and settings, and what only a browser can do */
const SCREEN_ONLY: Record<string, string[]> = {
  // signing in and out, password, second step
  "app/admin/login/actions.ts": ["signIn"],
  "app/admin/auth/confirm/actions.ts": ["openLink"],
  "app/admin/auth/reset/actions.ts": ["openReset"],
  "app/admin/forgot/actions.ts": ["sendReset"],
  "app/admin/password/actions.ts": ["setPassword"],
  "app/admin/mfa/actions.ts": ["startEnroll", "verifyCode"],
  "app/admin/(app)/signout/actions.ts": ["signOut"],
  // settings, users, demo data
  "app/admin/(app)/settings/actions.ts": ["saveFacts"],
  "app/admin/(app)/settings/ai/actions.ts": ["savePrompt"],
  "app/admin/(app)/settings/assistant/actions.ts": ["saveAssistantSettings"],
  "app/admin/(app)/settings/automations/actions.ts": ["saveAutomation", "runAutomationsNow"],
  "app/admin/(app)/settings/billing/actions.ts": ["saveBilling"],
  "app/admin/(app)/settings/demo/actions.ts": ["loadDemoAction", "setDemoEndAction", "purgeDemoAction"],
  "app/admin/(app)/settings/home/actions.ts": ["saveHeroFilm"],
  "app/admin/(app)/settings/services/actions.ts": ["sendTestEmail"],
  "app/admin/(app)/settings/users/actions.ts": ["invite", "setRole", "setActive", "resetCode"],
  // notifications, preferences, saved views
  "app/admin/(app)/notifications/actions.ts": ["loadNotifications", "subscribe", "unsubscribe", "savePrefs", "testPush"],
  "lib/admin/prefsActions.ts": ["savePrefs", "resetPrefs", "saveLang", "saveGuideHidden", "markSeen"],
  "lib/admin/views/actions.ts": ["saveView", "renameView", "shareView", "deleteView"],
  // the assistant's own panel: it reads through the commands the model has, and keeps its conversations
  "app/admin/(app)/assistant/actions.ts": ["readCard", "pastConversations", "openConversation", "addPhoto"],
  // files sent from the browser
  "app/admin/(app)/produits/actions.ts": ["uploadProductPhoto"],
  "app/admin/(app)/produits/studio/actions.ts": ["planShots"],
  "app/admin/(app)/orders/photoActions.ts": ["startPhoto", "savePhoto"],
  "app/admin/(app)/visits/actions.ts": ["startVisitUpload", "saveVisitPhoto"],
  "app/admin/(app)/sav/actions.ts": ["startCasePhoto", "saveCasePhoto"],
  "app/admin/(app)/deliveries/actions.ts": ["startUpload", "saveDeliveryPhoto"],
};

/** real admin work the assistant cannot do yet; an entry leaves when its action moves onto a command */
const NOT_YET: Record<string, string[]> = {
  "app/admin/(app)/journal/actions.ts": ["saveArticle", "setArticleStatus"],
  "app/admin/(app)/linkActions.ts": ["extendClientLink", "resetClientLink"],
  "app/admin/(app)/search/actions.ts": ["searchAction"],
};

const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [join(dir, e.name)] : []));

/** the exported actions of a "use server" file, each with whether it reaches `execute(…)`, itself or through a function beside it */
function actions(source: string): { name: string; runs: boolean }[] {
  const src = ts.createSourceFile("a.ts", source, ts.ScriptTarget.Latest, true);
  const fns = new Map<string, { exported: boolean; calls: Set<string> }>();
  const add = (name: string, body: ts.Node, exported: boolean) => {
    const calls = new Set<string>();
    const visit = (n: ts.Node) => { if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) calls.add(n.expression.text); ts.forEachChild(n, visit); };
    visit(body);
    fns.set(name, { exported, calls });
  };
  for (const s of src.statements) {
    const exported = ts.canHaveModifiers(s) && !!ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (ts.isFunctionDeclaration(s) && s.name && s.body) add(s.name.text, s.body, exported);
    if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) if (ts.isIdentifier(d.name) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) add(d.name.text, d.initializer, exported);
  }
  const runs = (name: string, seen = new Set<string>()): boolean => {
    if (name === "execute") return true;
    if (seen.has(name)) return false;
    seen.add(name);
    return [...(fns.get(name)?.calls ?? [])].some((c) => runs(c, seen));
  };
  return [...fns].filter(([, f]) => f.exported).map(([name]) => ({ name, runs: runs(name) }));
}

const files = [...walk("app/admin"), ...walk("lib/admin")].filter((f) => /^\s*["']use server["']/.test(readFileSync(f, "utf8")));
const found = files.flatMap((f) => actions(readFileSync(f, "utf8")).map((a) => ({ ...a, at: `${f.replaceAll("\\", "/")} ${a.name}` })));
const listed = [SCREEN_ONLY, NOT_YET].flatMap((l) => Object.entries(l).flatMap(([f, names]) => names.map((n) => `${f} ${n}`)));

describe("every admin action is a command, or says why not", () => {
  it("sees an action that runs a command, through a helper too, and one that does not", () => {
    expect(actions(`"use server"; const go = async () => execute(x, {}, c); export async function a() { await go(); } export const b = async () => save(); async function hidden() {}`))
      .toEqual([{ name: "a", runs: true }, { name: "b", runs: false }]);
    expect(found.length).toBeGreaterThan(80);
  });

  it("no action is left undecided: move it onto a command, or list it above with its reason", () => {
    expect(found.filter((a) => !a.runs && !listed.includes(a.at)).map((a) => a.at)).toEqual([]);
  });

  it("the lists hold only actions that exist and run no command", () => {
    const plain = found.filter((a) => !a.runs).map((a) => a.at);
    expect(listed.filter((l) => !plain.includes(l))).toEqual([]);
  });

  it("every command written is in the registry", () => {
    const names = walk("lib/admin/commands").flatMap((f) => [...readFileSync(f, "utf8").matchAll(/^ {2}name: "([a-z]+\.[a-z_]+)",$/gm)].map((m) => m[1]));
    expect(names.sort()).toEqual(COMMANDS.map((c) => c.name).sort());
  });
});
