// A picture's average colour, as "#rrggbb" (CON-166, ADR 0015). The site paints it behind the picture
// while it loads, so a slow network shows the right tone instead of a white or grey box.
import sharp from "sharp";

const hex = (n) => Math.round(n).toString(16).padStart(2, "0");

/** the mean of each colour channel of the image in `bytes` (PNG or JPEG) */
export async function averageColour(bytes) {
  const { channels } = await sharp(bytes).stats();
  return `#${channels.slice(0, 3).map((c) => hex(c.mean)).join("")}`;
}
