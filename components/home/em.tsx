/** "Du mur à la *pièce*" → the starred word set in italic; the one italic word of a heading */
export function em(text: string) {
  return text.split(/\*([^*]+)\*/).map((part, i) => (i % 2 ? <em key={i}>{part}</em> : part));
}

/** legacy: one italic word in the not-yet-redesigned shop headings (creer, photo) */
export const Sw = ({ children }: { children: React.ReactNode }) => <em className="sw">{children}</em>;
