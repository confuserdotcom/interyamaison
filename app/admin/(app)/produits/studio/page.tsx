import Link from "next/link";
import { requireStaff } from "@/lib/auth/session";
import { PhotoStudio } from "./PhotoStudio";

export const metadata = { title: "Studio photo" };

export default async function StudioPage() {
  await requireStaff();
  return (
    <>
      <header className="page-head">
        <div>
          <p className="meta"><Link className="link" href="/admin/produits">Produits</Link></p>
          <h1>Studio photo</h1>
          <p className="meta">D’une photo prise au téléphone, des photos de catalogue sous les bons angles.</p>
        </div>
      </header>
      <PhotoStudio />
    </>
  );
}
