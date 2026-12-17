import { createContext } from "react";
import { type Daylight, daylight } from "@/lib/daylight";

/**
 * The light of the room's time of day, for what in it is lit: the lamps, the window, the ceiling,
 * a neon sign. Kept apart from rooms.tsx so a piece can read it without pulling in the whole room.
 */
export type RoomLight = { day: Daylight; sunAt: [number, number, number] };
export const DAY_LIGHT: RoomLight = { day: daylight(13), sunAt: [0, 3.4, 4.4] };
export const LightCtx = createContext<RoomLight>(DAY_LIGHT);
/** the studio's light switch for the neon signs: true shows them switched off, as they are most of the day (CON-263) */
export const SignsOff = createContext(false);
