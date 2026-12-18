self.addEventListener("push", (event) => {
  const message = event.data ? event.data.json() : { title: "Bilancia", body: "", url: "/" };
  event.waitUntil(
    self.registration.showNotification(message.title, {
      body: message.body,
      icon: "/icons/192",
      badge: "/icons/192",
      data: { url: message.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin);
  const path = `${url.pathname}${url.search}`;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = windows.find((client) => client.url.startsWith(self.location.origin));
      if (!existing) return self.clients.openWindow(url.href);
      const focused = (await existing.focus().catch(() => null)) || existing;
      try {
        if (typeof focused.navigate === "function" && (await focused.navigate(url.href))) return;
      } catch {}
      focused.postMessage({ type: "navigate", path });
    })(),
  );
});
