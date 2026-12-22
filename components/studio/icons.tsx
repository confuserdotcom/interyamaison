import type React from "react";

/**
 * The studio's small line pictures (CON-323): one per step of the menu and one per control over the
 * view. Each is decorative, as the word next to it names it; they draw in the text's colour.
 */
const Icon = ({ d, children }: { d?: string; children?: React.ReactNode }) => (
  <svg className="s-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {d && <path d={d} />}
    {children}
  </svg>
);

/** step 1, the model: a mirror with an arched top in its frame */
export const ModelIcon = () => <Icon d="M6 21V10a6 6 0 0 1 12 0v11ZM9 21v-10a3 3 0 0 1 6 0v10" />;
/** step 2, the position: a piece with arrows that move it */
export const PositionIcon = () => (
  <Icon d="M12 3v5M12 16v5M3 12h5M16 12h5M10 5l2-2 2 2M10 19l2 2 2-2M5 10l-2 2 2 2M19 10l2 2-2 2">
    <rect x="9.5" y="9.5" width="5" height="5" rx="0.5" />
  </Icon>
);
/** step 3, the wall: courses of bricks */
export const WallIcon = () => <Icon d="M3 5h18v14H3ZM3 9.7h18M3 14.3h18M9 5v4.7M15 5v4.7M6 9.7v4.6M12 9.7v4.6M18 9.7v4.6M9 14.3V19M15 14.3V19" />;
/** step 4, the view: an eye */
export const ViewIcon = () => (
  <Icon d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z">
    <circle cx="12" cy="12" r="3" />
  </Icon>
);
/** the time of day: a sun */
export const LightIcon = () => (
  <Icon d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4">
    <circle cx="12" cy="12" r="4" />
  </Icon>
);
/** the measurements: a ruler */
export const DimsIcon = () => <Icon d="m3 16 13-13 5 5L8 21ZM7 12l2 2M10 9l2 2M13 6l2 2" />;
/** the people in front of the piece: a figure */
export const PeopleIcon = () => (
  <Icon d="M5.5 21v-2a6.5 6.5 0 0 1 13 0v2">
    <circle cx="12" cy="7.5" r="3.5" />
  </Icon>
);
