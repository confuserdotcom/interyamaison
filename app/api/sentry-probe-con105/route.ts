// TEMPORARY (CON-105): proves that preview builds upload source maps to Sentry.
// This branch is never merged; the PR is closed and the branch deleted after the check.
export const dynamic = "force-dynamic";

function probeSourceMaps(): never {
  throw new Error("CON105-SOURCEMAP-PROBE");
}

export function GET() {
  probeSourceMaps();
}
