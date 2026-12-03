// Studio addresses used by the golden tests (CON-16). Add new real examples here;
// never change or remove one, because old links must keep opening the same piece.
import type { PieceKind } from "./shop/pieces";

// Real addresses, taken from scripts/e2e/*.mjs and the room pages.
export const MIRROR_LINKS = [
  "r=hall&s=organic&w=95&h=135&f=brass&from=miroir-organique-laiton",
  "r=living&s=arch&w=80&h=160&f=brass&l=back&fresh=1",
  "r=living&s=arch&w=80&h=160&f=brass&y=100&fresh=1",
  "r=salon&s=round&w=80&f=oak&g=bronze&q=2&b=1",
  "r=bedroom&dc=bare",
  "r=bedroom&ww=300&wh=240",
  "r=living&s=arch&w=120&h=160&f=brass",
  "r=living&s=rect&w=50&h=60&y=90&q=3",
  "r=living&s=rect&w=50&h=70&y=90&q=4&arr=grid&gap=20",
  "r=living&w=120&h=160",
  "",
  "r=nowhere&s=%3Cscript%3E&w=abc",
];

export const PIECE_LINKS: [PieceKind, string][] = [
  ["neon", "type=neon&text=salam&w=90"],
  ["neon", "type=neon&text=Interya&font=script&color=ff2d95&w=120&backing=black&out=1&glow=60"],
  ["art", "type=art&w=60&h=80&r=living"],
  ["art", "type=art&art=peony&w=60&h=80&frame=brass"],
  ["wood", "type=wood&style=slats&wood=oak&w=120&h=240&led=1"],
  ["wallpaper", "type=wallpaper&pattern=arches&color=terracotta&area=12&pose=0"],
];
