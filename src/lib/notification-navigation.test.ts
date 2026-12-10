import { describe, expect, it } from "vitest";
import { notificationNavigationPath } from "./notification-navigation";

describe("notificationNavigationPath", () => {
  it("accepts internal paths from navigate messages", () => {
    expect(notificationNavigationPath({ type: "navigate", path: "/coach" })).toBe("/coach");
  });

  it("rejects other messages and external paths", () => {
    expect(notificationNavigationPath({ type: "other", path: "/coach" })).toBeNull();
    expect(notificationNavigationPath({ type: "navigate", path: "//evil.example" })).toBeNull();
    expect(notificationNavigationPath({ type: "navigate", path: "https://evil.example" })).toBeNull();
    expect(notificationNavigationPath(null)).toBeNull();
    expect(notificationNavigationPath("navigate")).toBeNull();
  });
});
