// Interya admin: shows phone alerts and opens the page they are about. Nothing is cached.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Interya", body: e.data ? e.data.text() : "" }; }
  const url = typeof d.url === "string" && d.url.startsWith("/admin") ? d.url : "/admin";
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || "Interya", {
      body: d.body || "", tag: d.tag, data: { url }, icon: "/admin-icon-192.png", badge: "/admin-icon-192.png",
    }),
    // an admin tab already open hears it too: SoundEffects plays the soft "notification" sound (CON-350)
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((all) => {
      for (const c of all) if (new URL(c.url).pathname.startsWith("/admin")) c.postMessage({ type: "admin-notification" });
    }),
  ]));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data?.url || "/admin";
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) if (new URL(c.url).pathname.startsWith("/admin")) { await c.focus(); return c.navigate(url); }
    return self.clients.openWindow(url);
  })());
});
