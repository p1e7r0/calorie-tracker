"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { notificationNavigationPath } from "@/lib/notification-navigation";

export function NotificationNavigation() {
  const router = useRouter();

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const container = navigator.serviceWorker;
    function handleMessage(event: MessageEvent) {
      const path = notificationNavigationPath(event.data);
      if (path) router.push(path);
    }
    container.addEventListener("message", handleMessage);
    container.startMessages();
    return () => container.removeEventListener("message", handleMessage);
  }, [router]);

  return null;
}
