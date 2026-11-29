import { describe, expect, it } from "vitest";
import { createForegroundRefreshTracker, foregroundRefreshMinimumHiddenDuration as minimum } from "./foreground-refresh";

describe("createForegroundRefreshTracker", () => {
  it("refreshes when the app comes back after being hidden long enough", () => {
    const tracker = createForegroundRefreshTracker();
    tracker.visit("/", 0);
    tracker.hide(1000);
    expect(tracker.show("/", 1000 + minimum)).toBe(true);
  });

  it("ignores a quick switch away and back", () => {
    const tracker = createForegroundRefreshTracker();
    tracker.visit("/", 0);
    tracker.hide(1000);
    expect(tracker.show("/", 1000 + minimum - 1)).toBe(false);
  });

  it("does not refresh when shown without having been hidden", () => {
    const tracker = createForegroundRefreshTracker();
    expect(tracker.show("/", 60_000)).toBe(false);
  });

  it("measures from the first hide when hide is reported twice", () => {
    const tracker = createForegroundRefreshTracker();
    tracker.hide(1000);
    tracker.hide(1000 + minimum - 1);
    expect(tracker.show("/", 1000 + minimum)).toBe(true);
  });

  it("refreshes a route loaded before the return when it is visited again", () => {
    const tracker = createForegroundRefreshTracker();
    tracker.visit("/", 0);
    tracker.visit("/add", 500);
    tracker.hide(1000);
    expect(tracker.show("/add", 10_000)).toBe(true);
    expect(tracker.visit("/add", 10_100)).toBe(false);
    expect(tracker.visit("/", 11_000)).toBe(true);
    expect(tracker.visit("/", 12_000)).toBe(false);
  });

  it("does not refresh a route seen for the first time", () => {
    const tracker = createForegroundRefreshTracker();
    tracker.hide(0);
    tracker.show("/", 10_000);
    expect(tracker.visit("/progress", 11_000)).toBe(false);
  });
});
