import { PageSkeleton } from "@/components/site/PageSkeleton";

/** shown while the server prepares this page (CON-197) */
export default function Loading() {
  return <PageSkeleton shape="catalogue" />;
}
