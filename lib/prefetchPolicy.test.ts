import { describe, expect, it } from "vitest";
import { prefetchPolicy } from "./prefetchPolicy";

describe("prefetchPolicy", () => {
  it("keeps today's viewport prefetch when the browser says nothing (iPhone Safari, Firefox)", () => {
    expect(prefetchPolicy(undefined)).toBe("viewport");
    expect(prefetchPolicy(null)).toBe("viewport");
    expect(prefetchPolicy({})).toBe("viewport");
  });

  it("keeps viewport prefetch on a good connection", () => {
    expect(prefetchPolicy({ effectiveType: "4g", downlink: 10, saveData: false })).toBe("viewport");
    expect(prefetchPolicy({ effectiveType: "4g", downlink: 1.6 })).toBe("viewport");
    // what a Chrome that has not measured its network yet reports, fast line or not (CI's runner, PR #464)
    expect(prefetchPolicy({ effectiveType: "4g", downlink: 1.45 })).toBe("viewport");
    expect(prefetchPolicy({ effectiveType: "4g", downlink: 1.55 })).toBe("viewport");
    expect(prefetchPolicy({ effectiveType: "4g", downlink: 1 })).toBe("viewport");
  });

  it("waits for intent when the visitor asked to save data, whatever the speed", () => {
    expect(prefetchPolicy({ saveData: true })).toBe("intent");
    expect(prefetchPolicy({ saveData: true, effectiveType: "4g", downlink: 10 })).toBe("intent");
  });

  it("waits for intent on 3g, 2g and slow-2g", () => {
    for (const effectiveType of ["3g", "2g", "slow-2g"]) expect(prefetchPolicy({ effectiveType })).toBe("intent");
  });

  it("waits for intent on a line under 1 Mbps the browser still calls 4g", () => {
    expect(prefetchPolicy({ effectiveType: "4g", downlink: 0.9 })).toBe("intent");
    expect(prefetchPolicy({ downlink: 0.4 })).toBe("intent");
  });

  it("ignores a downlink of 0 or less: Chrome reports 0 when it does not know yet or is offline", () => {
    expect(prefetchPolicy({ effectiveType: "4g", downlink: 0 })).toBe("viewport");
    expect(prefetchPolicy({ downlink: -1 })).toBe("viewport");
  });

  it("ignores values it does not know", () => {
    expect(prefetchPolicy({ effectiveType: "5g" })).toBe("viewport");
    expect(prefetchPolicy({ downlink: Number.NaN })).toBe("viewport");
  });
});
