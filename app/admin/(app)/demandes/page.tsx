import { redirect } from "next/navigation";

// Shop messages (photos to price, the online adviser, abandoned baskets) now live in the one
// Inbox, under their own chip (CON-41). Old bookmarks and Today's links land there.
export default async function ShopLeads({ searchParams }: { searchParams: Promise<{ vu?: string }> }) {
  const { vu } = await searchParams;
  redirect(vu === "1" ? "/admin/requests?tab=all&kind=lead" : "/admin/requests?kind=lead");
}
