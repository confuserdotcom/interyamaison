"use server";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { cmiConfig } from "@/lib/payments/cmi";
import { updateTag } from "next/cache";
import { removePublicPhotos } from "@/lib/server/privileged/gallery";
import { supabasePublic } from "@/lib/supabase/public";
import { reserveByNumber } from "@/lib/server/privileged/stock";
import { attachReviewPhoto, removeReviewPhotos, storeReviewPhoto } from "@/lib/server/privileged/reviewPhotos";
import { cleanReviewPhoto } from "@/lib/reviewPhotoClean";
import { sendAcceptedNotice, sendReviewNotice, sendStageUpdate } from "@/lib/track/send";
import { TRACK_WORDS, trackLang } from "@/lib/track/words";
import { reviewPush } from "@/lib/push/messages";
import { notifyNow } from "@/lib/push/server";

export type TrackState = { seq: number; error?: string };

const TOKEN = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const say = (f: FormData, code: string) => {
  const w = TRACK_WORDS[trackLang(f.get("lang"))].errors;
  return w[code] ?? w.other;
};

/** the client says yes on their link: the quote becomes an order */
export async function acceptOnLink(prev: TrackState, f: FormData): Promise<TrackState> {
  const seq = prev.seq + 1;
  const token = String(f.get("token") ?? ""), quote = String(f.get("quote") ?? "");
  if (!TOKEN.test(token) || !UUID.test(quote)) return { seq, error: say(f, "other") };
  const sb = supabasePublic();
  if (!sb) return { seq, error: say(f, "other") };
  const { data: order, error } = await sb.rpc("client_accept", { p_token: token, p_quote: quote });
  if (error || !order) return { seq, error: say(f, error?.message ?? "other") };
  // what the atelier's notice says comes from the database, never from the form
  const { data: v } = await sb.rpc("client_view", { p_token: token });
  const view = v as { name?: string; quote?: { number?: string } } | null;
  // the mails go after the answer, so the client never waits on them
  after(async () => {
    await sendAcceptedNotice({ quote: view?.quote?.number ?? "", order, client: view?.name || "Le client" });
    await sendStageUpdate(order, "confirmed");
    await reserveByNumber(order);
  });
  redirect(`/suivi/${token}?ok=accepte`);
}

/** the client's card payment: a CMI link for what is due, then CMI's page */
export async function payOnLink(prev: TrackState, f: FormData): Promise<TrackState> {
  const seq = prev.seq + 1;
  const token = String(f.get("token") ?? "");
  if (!TOKEN.test(token)) return { seq, error: say(f, "other") };
  if (!cmiConfig()) return { seq, error: say(f, "off") };
  const sb = supabasePublic();
  if (!sb) return { seq, error: say(f, "other") };
  const { data: pay, error } = await sb.rpc("client_pay", { p_token: token });
  if (error || !pay) return { seq, error: say(f, error?.message ?? "other") };
  redirect(`/payer/${pay}`);
}

/** the client's review of a delivered order; they may correct it until the atelier decides */
export async function reviewOnLink(prev: TrackState, f: FormData): Promise<TrackState> {
  const seq = prev.seq + 1;
  const token = String(f.get("token") ?? "");
  const stars = Number(f.get("stars"));
  const text = String(f.get("text") ?? "").slice(0, 2000);
  if (!TOKEN.test(token)) return { seq, error: say(f, "other") };
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { seq, error: say(f, "bad_stars") };
  // the photo is checked and cleaned before anything is written, so a bad file changes nothing
  const file = f.get("photo");
  const photo = await cleanReviewPhoto(file instanceof File ? file : null);
  if (photo === "bad") return { seq, error: say(f, "bad_photo") };
  const sb = supabasePublic();
  if (!sb) return { seq, error: say(f, "other") };
  const { data: order, error } = await sb.rpc("client_review", { p_token: token, p_stars: stars, p_text: text, p_publish: f.get("publish") === "on" });
  if (error || !order) return { seq, error: say(f, error?.message ?? "other") };
  if (photo !== "none" || f.get("photo_remove") === "on") {
    const name = photo === "none" ? null : await storeReviewPhoto(photo.body);
    if (photo !== "none" && !name) return { seq, error: say(f, "photo_failed") };
    const r = await attachReviewPhoto(token, name);
    if ("error" in r) {
      await removeReviewPhotos([name]);
      return { seq, error: say(f, "photo_failed") };
    }
    await removeReviewPhotos([r.replaced]);
  }
  after(async () => {
    await sendReviewNotice({ order, stars, text: text.trim() });
    await notifyNow("review_new", reviewPush({ order, stars }));
  });
  redirect(`/suivi/${token}?ok=avis#avis`);
}

/** the client says whether photos of their piece may go on the site; a no takes them down at once */
export async function galleryOnLink(prev: TrackState, f: FormData): Promise<TrackState> {
  const seq = prev.seq + 1;
  const token = String(f.get("token") ?? ""), answer = f.get("ok");
  if (!TOKEN.test(token)) return { seq, error: say(f, "other") };
  if (answer !== "yes" && answer !== "no") return { seq, error: say(f, "bad_answer") };
  const sb = supabasePublic();
  if (!sb) return { seq, error: say(f, "other") };
  const { data: gone, error } = await sb.rpc("client_gallery", { p_token: token, p_ok: answer === "yes" });
  if (error) return { seq, error: say(f, error.message) };
  await removePublicPhotos(gone ?? []);
  updateTag("gallery");
  redirect(`/suivi/${token}?ok=photos#photos-site`);
}
