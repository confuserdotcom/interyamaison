import type { EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { safeNext } from "@/lib/auth/access";
import { supabaseServer } from "@/lib/supabase/server";

const TYPES: EmailOtpType[] = ["invite", "recovery", "email"];

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const token_hash = q.get("token_hash"), type = q.get("type") as EmailOtpType | null;
  if (token_hash && type && TYPES.includes(type)) {
    const { error } = await (await supabaseServer()).auth.verifyOtp({ type, token_hash });
    if (!error) return NextResponse.redirect(new URL(safeNext(q.get("next")), req.url));
  }
  return NextResponse.redirect(new URL("/admin/login?link=expired", req.url));
}
