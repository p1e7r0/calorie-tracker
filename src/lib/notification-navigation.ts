import { safeInternalPath } from "./safe-path";

export function notificationNavigationPath(data: unknown) {
  if (typeof data !== "object" || data === null) return null;
  const message = data as { type?: unknown; path?: unknown };
  if (message.type !== "navigate") return null;
  return safeInternalPath(message.path, "") || null;
}
