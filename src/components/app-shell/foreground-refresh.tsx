"use client";

import { usePathname, useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";
import { createForegroundRefreshTracker } from "@/lib/foreground-refresh";

// Shared by the (app) and (focus) layouts: only the visible one listens, both must agree on what is stale.
const tracker = createForegroundRefreshTracker();

export function ForegroundRefresh() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const refresh = () => startTransition(() => router.refresh());

    if (document.hidden) tracker.hide(Date.now());
    else if (tracker.visit(pathname, Date.now())) refresh();

    function handleVisibilityChange() {
      if (document.hidden) tracker.hide(Date.now());
      else if (tracker.show(pathname, Date.now())) refresh();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [router, pathname]);

  return null;
}
