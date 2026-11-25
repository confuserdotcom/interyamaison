/** "Du mur à la *pièce*" → the starred word set apart (brass, see `em` in galerie.css); the one marked word of a heading */
export function em(text: string) {
  return text.split(/\*([^*]+)\*/).map((part, i) => (i % 2 ? <em key={i}>{part}</em> : part));
}

