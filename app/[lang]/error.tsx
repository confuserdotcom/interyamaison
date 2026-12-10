"use client";
import { useParams } from "next/navigation";
import { ErrorBody } from "@/components/ErrorBody";

/** A public page that breaks while drawing: reported to Sentry, and the visitor keeps a way on (CON-105). */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  const lang = useParams<{ lang?: string }>().lang === "en" ? "en" : "fr";
  return <ErrorBody lang={lang} error={error} retry={retry} />;
}
