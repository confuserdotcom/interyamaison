/** One hidden SVG holding the clip paths every arch and pebble picture uses (objectBoundingBox units). */
export function ArchDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute" }}>
      <defs>
        <clipPath id="arch" clipPathUnits="objectBoundingBox">
          <path d="M0,1 V0.5 A0.5,0.5 0 0 1 1,0.5 V1 Z" />
        </clipPath>
        {/* a river pebble: slightly lopsided, like an organic mirror */}
        <clipPath id="pebble" clipPathUnits="objectBoundingBox">
          <path d="M0.52,0.01 C0.74,0.00 0.93,0.10 0.98,0.31 C1.02,0.52 0.97,0.74 0.85,0.89 C0.73,1.01 0.53,1.00 0.36,0.97 C0.17,0.94 0.03,0.80 0.01,0.60 C-0.01,0.40 0.05,0.20 0.20,0.09 C0.30,0.02 0.41,0.01 0.52,0.01 Z" />
        </clipPath>
      </defs>
    </svg>
  );
}
