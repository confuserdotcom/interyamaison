import { useId, type ReactNode } from "react";
import type { PairId } from "@/lib/looks";

// Paths use a 500 × 500 view of the original square photos. Keep furniture outside
// the reveal, so moving the handle only replaces the part being fitted.
const outlines: Record<PairId, string> = {
  salon: "M24 50H477V392H449V343Q449 320 440 314Q428 305 404 304L408 290L383 292L385 281Q355 287 320 280L319 287H167L166 279Q139 286 101 281L107 305Q80 302 60 316Q50 323 51 357V392H24Z",
  chambre: "M25 55H477V381H437L426 365Q410 315 352 295L355 246Q308 253 252 243L249 255L249 243Q199 252 144 246L148 294Q97 319 77 365L68 381H27Z",
  tv: "M26 0H474V392L500 420V440H54L96 394L94 323L90 320L89 261L59 266L62 224L26 233Z",
  dressing: "M69 33H430V429L454 455H46L69 429Z",
  entree: "M108 37H239Q247 54 258 37H427V425L445 458H86L109 415Z",
  bain: "M86 15H416V442L441 483H60L86 442Z",
  bureau: "M25 0H485V460H25Z",
  commerce: `M53 47H468V296L434 284H400L398 257H389L387 240H375L373 258L355 252V284H273L268 267H262L260 284H252V267L230 264L228 284H225L221 243L225 210H199L204 243L199 284H192V229H188V219H124V229H118V284H80L53 294Z
    M46 303H467V427H373L365 344Q385 330 359 332H322Q297 333 316 346L307 427H204L196 344Q218 330 191 332H152Q128 333 148 345L138 427H46Z
    M157 345H185L192 397H150Z M149 411H193L194 427H147Z
    M326 345H354L361 397H319Z M318 411H362L363 427H316Z`,
};

export function Room({ room, base, finish }: { room: PairId; base: ReactNode; finish: ReactNode }) {
  const clip = useId();
  const salon = room === "salon";
  return (
    <div className={`ba-room ba-${room}`}>
      {base}
      {/* Lower the interior hanging bay to register the rail and hems with the freestanding rack. */}
      {room === "dressing" && <div className="ba-rail" aria-hidden="true">{base}</div>}
      <svg width="0" height="0" aria-hidden="true">
        <clipPath id={clip} clipPathUnits="objectBoundingBox">
          <path transform="scale(.002)" d={outlines[room]} />
        </clipPath>
      </svg>
      <div className={salon ? "ba-reveal" : "ba-bare"}>
        <div className="ba-change" style={{ clipPath: `url(#${clip})` }}>
          {finish}
          {room === "tv" && <div className="ba-screen" aria-hidden="true">{finish}</div>}
        </div>
      </div>
    </div>
  );
}
