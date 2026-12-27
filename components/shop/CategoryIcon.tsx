import type { CategoryId } from "@/lib/shop/catalog";

// Each silhouette fits the same optical box as the small checkout icons.
const marks = {
  all: <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />,
  miroirs: <><rect x="5" y="2" width="14" height="20" rx="7" /><path d="m9 12 4-4m-2 7 4-4" /></>,
  bois: <path d="M3 3h18v18H3zM7 3v18m4-18v18m4-18v18m3-13v5" />,
  neons: <path d="M2 16c3 0 5-12 9-12 5 0-6 16-1 16 4 0 6-14 9-14 3 0-3 10 3 10" />,
  "papier-peint": <><path d="M5 17V4c0-1 1-2 3-2h11v13H8a3 3 0 1 0 0 6h11v-6M8 18h8" /><path d="m12 5 2.5 3.5L12 12 9.5 8.5Z" /></>,
  tableaux: <><rect x="2" y="4" width="20" height="16" rx="1" /><circle cx="8" cy="9" r="1.6" /><path d="m2 18 6-5 3 2 5-6 6 7" /></>,
  "sur-mesure": <path d="m2 16 14-14 6 6L8 22zM6 12l3 3m0-6 2 2m1-5 3 3" />,
};

export function CategoryIcon({ id }: { id: CategoryId | "all" }) {
  return <svg className="cat-tab-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{marks[id]}</svg>;
}
