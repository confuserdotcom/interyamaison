export const dynamic = "force-static";
export function GET() {
  return Response.json({
    name: "Interya Admin", short_name: "Interya", start_url: "/admin", scope: "/admin", display: "standalone",
    background_color: "#fafaf7", theme_color: "#fafaf7", lang: "fr",
    icons: [
      { src: "/admin-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/admin-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/admin-icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }, { headers: { "Content-Type": "application/manifest+json" } });
}
