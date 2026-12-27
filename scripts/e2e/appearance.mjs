// node scripts/e2e/appearance.mjs http://localhost:3112
import { open, checker } from "./browser.mjs";

const base = process.argv[2] ?? "http://localhost:3112";
const { check, done } = checker();
for (const [w, h, lang] of [[390, 844, "fr"], [1440, 900, "en"], [320, 740, "en"]]) {
  const b = await open(w, h, { reduce: w === 320 });
  const scheme = (value) => b.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }, { name: "prefers-reduced-motion", value: w === 320 ? "reduce" : "no-preference" }] });
  const verify = async (dark) => {
    const bg = dark ? "rgb(28, 20, 16)" : "rgb(238, 235, 230)";
    const mode = dark ? "evening" : "day";
    check(await b.wait(`getComputedStyle(document.body).backgroundColor === "${bg}" &&
      getComputedStyle(document.querySelector(".looks-entree"), "::after").opacity === "${dark ? 1 : 0}" &&
      getComputedStyle(document.querySelector(".looks-tv"), "::before").opacity === "${dark ? 0 : 1}" &&
      document.querySelector(".hero-media img").naturalWidth > 0`),
      `${w} ${lang} ${mode} palette and wall lighting`);
    if (process.env.SHOTS_DIR) await b.shot(`${process.env.SHOTS_DIR}/${mode}-${w}.png`);
  };
  try {
    await scheme("dark");
    await b.go(`${base}/${lang}`);
    await b.wait('document.querySelector(".site-header .appearance")?.tapsLive', 15000);
    await verify(false);
    await b.ev(`document.querySelector('input[name="look-wood"][value="oak"]').click();
      window.sizeChoice = document.querySelectorAll(".shelf-card input")[1]; sizeChoice.click(); true`);
    if (w !== 320) check(await b.wait('!!document.querySelector(".hero-film[data-live]")'), `${w} film plays automatically`);
    await b.ev('window.film = document.querySelector(".hero-film"); window.walls = [...document.querySelectorAll(".looks-walls img")].map(i => i.src).join()');
    await b.ev('window.salon = document.querySelector(".ba-salon img"); window.preview = document.querySelector(".ws-room"); true');
    check(await b.ev('getComputedStyle(document.querySelector(".ba-salon"), "::after").opacity === "0" && preview.loading === "lazy"'), `${w} daylight and lazy room backdrop`);
    await b.click(".appearance");
    check(await b.wait('salon === document.querySelector(".ba-salon img") && preview === document.querySelector(".ws-room") && getComputedStyle(document.querySelector(".ba-salon"), "::after").opacity === "1"'), `${w} the cove lights up without replacing the furniture or backdrop`);
    check(await b.ev('[...document.querySelectorAll(".cp-acts > *")].every(e => {const r=e.getBoundingClientRect();return r.height >= 44 && r.left >= 0 && r.right <= innerWidth})'), `${w} preview controls fit and have touch targets`);
    await verify(true);
    check(await b.ev('film === document.querySelector(".hero-film") && walls === [...document.querySelectorAll(".looks-walls img")].map(i => i.src).join()'), `${w} no film restart or wall replacement`);
    check(await b.wait(`sizeChoice.checked && document.querySelector(".looks-tv").dataset.showing === "/ambiance/tv-oak.webp"`), `${w} keeps selected oak and size`);
    await b.ev('localStorage.setItem("interya-favs-v1", JSON.stringify([{slug:"mirror",name:"Mirror",at:1}]))');
    await scheme("light");
    await b.go(`${base}/${lang}`);
    await verify(true);
    check(await b.wait(`!!document.querySelector(".fav-link") && document.querySelector(".menu-btn").getBoundingClientRect().right <= innerWidth && document.querySelector(".appearance").getBoundingClientRect().width >= 44`), `${w} header fits with favourites`);
    await b.ev('document.querySelector(".appearance").focus()');
    await b.key("Enter");
    await verify(false);
    await scheme("dark");
    await verify(false);
    if (w !== 320) {
      await b.go(`${base}/${lang}/creer`);
      const covers = '[...document.querySelectorAll(".create-card .pic")]';
      check(await b.wait(`${covers}.length === 5 && ${covers}.every(el => el.querySelector(".evening-shade"))`), w + " creation cards share catalogue lighting");
      await b.go(`${base}/${lang}/catalogue`);
      await b.ev('window.card = document.querySelector("[data-light-pair]"); card.scrollIntoView({block:"center"}); true');
      check(await b.ev(`[...document.querySelectorAll(".pcard-img")].every(el => el.querySelectorAll("img").length === 1) &&
        ["hollywood","rectangle-led","goutte-led","salon-logo","nuage-led","mur-tv-niche","mur-tv-tasseaux","bardage-mural","separation-niches","separation-ajouree","entree-lune","entree-demi-lune"].every(id => {
          const pic = document.querySelector('.pcard [data-evening="' + id + '"]');
          return pic && !pic.querySelector("img").src.includes("-soir.jpg") &&
            getComputedStyle(pic.querySelector(".evening-shade")).maskImage.includes("/lighting/" + id + ".svg");
        })`), `${w} one photo per card and a matching mask on every evening pair`);
      const allCards = `[...document.querySelectorAll(".pcard-img")]`;
      check(await b.ev(`${allCards}.length === 27 && ${allCards}.every(el => el.matches("[data-light-pair]") && el.querySelector(".evening-shade"))`), `${w} all 27 cards have a light layer`);
      const layer = 'card.querySelector(".evening-shade")';
      const shows = (on) => b.wait(`getComputedStyle(${layer}).opacity === "${on ? 1 : 0}" && card.querySelector("img").naturalWidth > 0 && getComputedStyle(card.querySelector("img")).transform === "none"`);
      const move = async (over) => {
        const point = await b.ev('card.getBoundingClientRect().toJSON()');
        await b.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: over ? point.x + 20 : 1, y: over ? point.y + 50 : 1 });
      };
      await move(false);
      check(await shows(false), `${w} day first`);
      if (w > 600) { await move(true); check(await shows(true), "day hover shows evening"); await move(false); }
      await b.ev('document.querySelector(".appearance").click()');
      check(await shows(true), `${w} evening first`);
      check(await b.wait(`${allCards}.every(el => getComputedStyle(el.querySelector(".evening-shade")).opacity === "1")`), `${w} evening across the catalogue`);
      if (w > 600) { await move(true); check(await shows(false), "evening hover shows day"); }
    } else {
      check(await b.ev('getComputedStyle(document.querySelector(".looks-tv"),"::after").transitionDuration === "0s"'), "reduced motion");
    }
  } finally { b.close(); }
}
process.exit(done() ? 1 : 0);
