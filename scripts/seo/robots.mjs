// robots.txt as a crawler reads it (RFC 9309): its own group if there is one, else "*";
// the longest matching rule wins, and "allow" wins a tie.

/** the same list as AI_SEARCH_BOTS in lib/seo.ts; scripts/seo/robots.test.ts keeps them equal */
export const AI_SEARCH_BOTS = ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Perplexity-User", "Claude-SearchBot", "Claude-User"];

export function allowed(txt, bot, path) {
  const groups = [];
  let agents = null;
  for (const raw of txt.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, "").match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === "user-agent") {
      if (!agents || agents.rules.length) groups.push((agents = { names: [], rules: [] }));
      agents.names.push(m[2].toLowerCase());
    } else if (agents) agents.rules.push({ allow: key === "allow", path: m[2] });
  }
  const named = groups.filter((g) => g.names.includes(bot.toLowerCase()));
  const rules = (named.length ? named : groups.filter((g) => g.names.includes("*"))).flatMap((g) => g.rules);
  const hit = rules
    .filter((r) => r.path && path.startsWith(r.path))
    .sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
  return hit ? hit.allow : true;
}
