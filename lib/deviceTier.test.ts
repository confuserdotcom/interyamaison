import { describe, expect, it } from "vitest";
import { drawnInSoftware, startTier } from "./deviceTier";

const desk = { cores: 8, memory: 8, touch: false };
const phone = { cores: 8, memory: 6, touch: true };

describe("start tier", () => {
  it.each([
    ["ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)", 2],
    ["ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)", 2],
    ["ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)", 2],
    ["Apple GPU", 2],
    ["ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)", 1],
    ["ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)", 0],
    ["ANGLE (Intel, Intel(R) HD Graphics 520 Direct3D11 vs_5_0 ps_5_0, D3D11)", 0],
    ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)", 0],
    ["ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)", 0],
    ["ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)", 0],
    ["ANGLE (Intel, Intel(R) Iris(R) Plus Graphics 640 Direct3D11 vs_5_0 ps_5_0, D3D11)", 0],
    ["ANGLE (NVIDIA, NVIDIA GeForce MX150 Direct3D11 vs_5_0 ps_5_0, D3D11)", 0],
    ["", 1],
  ])("desktop %s → %i", (gpu, tier) => {
    expect(startTier({ gpu, ...desk })).toBe(tier);
  });

  it.each([
    ["Apple GPU", 1],
    ["Adreno (TM) 740", 1],
    ["Mali-G710 MC10", 1],
    ["Adreno (TM) 610", 0],
    ["Mali-G52 MC2", 0],
    ["PowerVR Rogue GE8320", 0],
  ])("phone %s → %i", (gpu, tier) => {
    expect(startTier({ gpu, ...phone })).toBe(tier);
  });

  it("a phone never starts on the top step", () => {
    expect(startTier({ gpu: "ANGLE (Apple, ANGLE Metal Renderer: Apple M2)", ...phone })).toBe(1);
  });

  it("little memory or a few cores on a phone means the lowest step", () => {
    expect(startTier({ gpu: "Apple GPU", cores: 8, memory: 2, touch: false })).toBe(0);
    expect(startTier({ gpu: "Adreno (TM) 740", cores: 4, memory: 0, touch: true })).toBe(0);
  });

  it("so does a computer with four threads or 4 GB", () => {
    expect(startTier({ gpu: "", cores: 4, memory: 8, touch: false })).toBe(0);
    expect(startTier({ gpu: "", cores: 8, memory: 4, touch: false })).toBe(0);
    expect(startTier({ gpu: "Apple GPU", cores: 4, memory: 0, touch: false })).toBe(2);
  });
});

describe("drawn in software", () => {
  it.each([
    ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)", true],
    ["llvmpipe (LLVM 15.0.7, 256 bits)", true],
    ["ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)", true],
    ["ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)", false],
    ["Mali-G57 MC2", false],
    ["Apple GPU", false],
    ["", false],
  ])("%s: %s", (gpu, soft) => expect(drawnInSoftware(gpu)).toBe(soft));
});
