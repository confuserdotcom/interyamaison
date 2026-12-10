// Golden test for the studio address format (CON-16).
// The snapshot was recorded BEFORE the version parameter existed, so it proves
// that every address seen today still opens the same piece. Do not update the
// snapshot to make a change pass: a difference means old shared links and old
// orders would open a different piece.
import { describe, expect, it } from "vitest";
import { fromQuery, toQuery } from "./mirror";
import { MIRROR_LINKS, PIECE_LINKS } from "./linkFormat.fixtures";
import { pieceFromQuery, pieceToQuery } from "./shop/pieces";

describe("studio address format, as it is today", () => {
  it.each(MIRROR_LINKS)("mirror %s", (link) => {
    const { fo, pm, ...spec } = fromQuery(new URLSearchParams(link));
    // the frame's own outline came later (CON-71, ADR 0010): every old link has none
    expect({ fo, pm }).toEqual({ fo: "follow", pm: 10 });
    expect({ spec, written: toQuery({ ...spec, fo, pm }) }).toMatchSnapshot();
  });

  it.each(PIECE_LINKS)("%s %s", (kind, link) => {
    const spec = pieceFromQuery(kind, new URLSearchParams(link));
    expect({ spec, written: pieceToQuery(spec) }).toMatchSnapshot();
  });
});
