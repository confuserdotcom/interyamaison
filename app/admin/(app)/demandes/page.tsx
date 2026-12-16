import { redirect } from "next/navigation";

// Shop messages (photos to price, the online adviser, abandoned baskets) now live in the one
// Inbox, as a channel (CON-41, CON-175). Old bookmarks and Today's links land there.
export default async function ShopLeads({ searchParams }: { searchParams: Promise<{ vu?: string }> }) {
  const { vu } = await searchParams;
  redirect(vu === "1" ? "/admin/requests?f=channel:lead" : "/admin/requests?f=channel:lead,state:todo");
}
