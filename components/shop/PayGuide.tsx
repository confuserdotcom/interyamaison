import { shopCopy } from "@/lib/shop/copy";
import { type GuideFacts, payGuide } from "@/lib/shop/payGuide";
import type { PaymentId } from "@/lib/shop/settings";
import type { Locale } from "@/lib/site";

/** how to pay this way, step by step (CON-298) */
export function PayGuide({ id, lang, facts, open = true }: { id: PaymentId; lang: Locale; facts: GuideFacts; open?: boolean }) {
  return (
    <details className="pay-guide" open={open} data-pay-guide={id} key={id}>
      <summary>{shopCopy[lang].payInfo.guide(shopCopy[lang].pay[id].t)}</summary>
      <ol className="steps">{payGuide(id, lang, facts).map((x) => <li key={x}>{x}</li>)}</ol>
    </details>
  );
}
