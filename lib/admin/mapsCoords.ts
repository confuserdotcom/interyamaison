// The spot on the map, read from a Google Maps link, so staff paste the link and never type
// a latitude (CON-172, docs/ADMIN-DESIGN.md §4). Short links (maps.app.goo.gl) do not hold it.

export type Coords = { lat: number; lng: number };

const pair = (a: string, b: string): Coords | null => {
  const lat = Number(a), lng = Number(b);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
};

const NUM = String.raw`(-?\d{1,3}(?:\.\d+)?)`;

export function coordsFromMapsUrl(url: string): Coords | null {
  let s: string;
  try { s = decodeURIComponent(url); } catch { s = url; }
  // the pin itself first, then a search for a point, then the camera position
  const pin = s.match(new RegExp(`!3d${NUM}!4d${NUM}`));
  if (pin) return pair(pin[1], pin[2]);
  const query = s.match(new RegExp(`[?&](?:q|query|ll)=${NUM},\\s*${NUM}(?:&|$)`));
  if (query) return pair(query[1], query[2]);
  const camera = s.match(new RegExp(`/@${NUM},${NUM}`));
  if (camera) return pair(camera[1], camera[2]);
  return null;
}
