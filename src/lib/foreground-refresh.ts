export const foregroundRefreshMinimumHiddenDuration = 3000;

/**
 * Decides when the screen must reload its server data because something outside the app (the Claude connector, Siri,
 * Home Assistant) may have written while the app was in the background. Times are milliseconds.
 */
export function createForegroundRefreshTracker() {
  let hiddenAt: number | null = null;
  let returnedAt = 0;
  const loadedAt = new Map<string, number>();

  return {
    hide(now: number) {
      hiddenAt ??= now;
    },
    /** The app is visible again on `path`: true when the route must be refreshed. */
    show(path: string, now: number) {
      const hiddenSince = hiddenAt;
      hiddenAt = null;
      if (hiddenSince === null || now - hiddenSince < foregroundRefreshMinimumHiddenDuration) return false;
      returnedAt = now;
      loadedAt.set(path, now);
      return true;
    },
    /** `path` is on screen after a navigation: true when it was loaded before the last return to the foreground. */
    visit(path: string, now: number) {
      const previous = loadedAt.get(path);
      if (previous !== undefined && previous >= returnedAt) return false;
      loadedAt.set(path, now);
      return previous !== undefined;
    },
  };
}
