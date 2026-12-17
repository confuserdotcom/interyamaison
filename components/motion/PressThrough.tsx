"use client";

import { useEffect } from "react";
import { installPressThrough } from "./fadePress";

/** Mounted once in the site layout: a press during the page cross-fade reaches the new page (CON-274). */
export function PressThrough() {
  useEffect(() => installPressThrough(), []);
  return null;
}
