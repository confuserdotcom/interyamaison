// temporary audit for CON-51: who signs in and how
const fs = require("fs");
const dir = "scripts/e2e";
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".mjs"))) {
  const t = fs.readFileSync(dir + "/" + f, "utf8");
  const hasLogin = /from ['"]\.\/login\.mjs['"]/.test(t) || /from ['"]\.\.\/e2e\/login/.test(t);
  const importsTotp = /from ['"]\.\/totp\.mjs['"]/.test(t);
  const callsTotp = /\btotp\(/.test(t);
  const fresh = /freshCode/.test(t);
  if (callsTotp || !hasLogin) console.log(f, "| login:", hasLogin, "| totpImported:", importsTotp, "| totpCalled:", callsTotp, "| fresh:", fresh);
}