/** "Du mur à la *pièce*" → the starred word set in italic; the one italic word of a heading */
export function em(text: string) {
  return text.split(/\*([^*]+)\*/).map((part, i) => (i % 2 ? <em key={i}>{part}</em> : part));
}

