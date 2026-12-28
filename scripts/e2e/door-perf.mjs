// Run against a local production build. Frame intervals are diagnostics,
// not CI thresholds or measurements of physical GPU presentation.
import assert from "node:assert/strict";
import { join } from "node:path";
import { open, sleep } from "./browser.mjs";

const base = process.argv[2];
assert(base, "Pass the local site URL");
for (const [reduce, cpu] of [[true, 1], [false, 4], [false, 1]]) {
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    const b = await open(width, height, { reduce });
    try {
      await b.go(`${base}/en`, { wait: 1600 });
      await b.ev(`window.card = document.querySelector(".s3d-world");
        card.scrollIntoView({block:"center", behavior:"instant"}); true`);
      await sleep(1100);
      if (reduce) {
        const cut = width < height ? "tall" : "wide";
        assert(await b.wait(`card.querySelector("img").naturalWidth > 0 &&
          card.querySelector("img").currentSrc.endsWith("/studio/room-${cut}.webp") &&
          !card.querySelector("video").src`));
        if (process.env.SHOTS_DIR) await b.shot(join(process.env.SHOTS_DIR, `${width}-still.png`));
      }
      await b.click(".s3d-enter");
      assert(await b.wait('card.querySelector("iframe")?.contentDocument?.documentElement.dataset.door === "open"', 45000));
      await b.ev(`window.studio = card.querySelector("iframe").contentWindow;
        studio.document.querySelector("input[name=shape]:not(:checked)").click(); true`);
      await sleep(2400);
      await b.send("Emulation.setCPUThrottlingRate", { rate: cpu });
      await b.ev(`window.times = []; window.tasks = [];
        new PerformanceObserver(list => tasks.push(...list.getEntries().map(e => Math.round(e.duration))))
          .observe({type:"longtask"});
        requestAnimationFrame(function tick(t) {
          times.push(t);
          if (card.dataset.stage !== "shut") requestAnimationFrame(tick);
        });
        card.querySelector(".s3d-leave").click(); true`);
      assert(await b.wait('card.dataset.stage === "shut"', 10000));
      await sleep(250);
      const metrics = await b.ev(`(() => {
        const gaps = times.slice(1).map((t,i) => t - times[i]);
        return {frames: times.length, duration: Math.round(times.at(-1) - times[0]),
          maxGap: Math.round(Math.max(0, ...gaps)), over25: gaps.filter(x => x > 25).length, tasks};
      })()`);
      console.log({ width, reduce, cpu, ...metrics });
      if (reduce) assert(metrics.duration < 150, "Reduced motion should bypass the return animation");
      // Allow pending textures to finish before measuring idle WebGL.
      assert(await b.wait("studio.performance.now() - studio.__studioDrawn.last >= 750", 15000));
      const transform = 'getComputedStyle(card.querySelector(".s3d-travel")).transform';
      const before = await b.ev(transform);
      const last = await b.ev("studio.__studioDrawn.last");
      await sleep(800);
      assert.equal(await b.ev("studio.__studioDrawn.last"), last, "The canvas should rest");
      assert.equal((await b.ev(transform)) !== before, !reduce, "Only the framing should move");
      if (!reduce) {
        await b.click(".s3d-motion");
        await sleep(120);
        const paused = await b.ev(transform);
        await sleep(400);
        assert.equal(await b.ev(transform), paused, "Pause should freeze framing");
        await b.click(".s3d-motion");
        assert(await b.wait('card.querySelector(".s3d-travel").hasAttribute("data-moving")'));
        await b.ev('scrollTo({top:0, behavior:"instant"}); true');
        assert(await b.wait('!card.querySelector(".s3d-travel").hasAttribute("data-moving")'));
        await b.ev('card.scrollIntoView({block:"center", behavior:"instant"}); true');
        assert(await b.wait('card.querySelector(".s3d-travel").hasAttribute("data-moving")'));
      }
      assert(await b.ev('studio.document.documentElement.dataset.door === "parked" && card.querySelector("video").paused'));
      await b.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      await b.click(".s3d-enter");
      assert(await b.wait('studio.document.documentElement.dataset.door === "open"'));
      await b.ev('studio.document.querySelector("input[name=shape]:checked").focus(); true');
      await b.key("Escape");
      assert(await b.wait('card.dataset.stage === "shut"'));
    } finally {
      b.close();
    }
  }
}
