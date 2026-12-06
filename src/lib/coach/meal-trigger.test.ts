import { describe, expect, it } from "vitest";
import {
  followsAnotherMealNotification,
  isStaleClaim,
  mealIsSettled,
  mealNotificationSpacingMilliseconds,
  mealQuietSeconds,
  mealSlot,
  staleClaimMilliseconds,
} from "./meal-trigger";

const now = new Date("2026-12-06T12:00:00Z");
const ago = (milliseconds: number) => new Date(now.getTime() - milliseconds);

describe("mealIsSettled", () => {
  it("waits while entries are still being added", () => {
    expect(mealIsSettled({ mealEntryCount: 2, secondsSinceLastEntry: mealQuietSeconds - 1 })).toBe(false);
  });

  it("is settled once the last entry is old enough", () => {
    expect(mealIsSettled({ mealEntryCount: 2, secondsSinceLastEntry: mealQuietSeconds })).toBe(true);
  });

  it("is never settled when the meal has no entries left", () => {
    expect(mealIsSettled({ mealEntryCount: 0, secondsSinceLastEntry: 300 })).toBe(false);
    expect(mealIsSettled({ mealEntryCount: 0, secondsSinceLastEntry: null })).toBe(false);
  });
});

describe("isStaleClaim", () => {
  const claim = { level: "normal", text: null, sent: false, createdAt: ago(staleClaimMilliseconds) };

  it("flags an old claim that never got a text", () => {
    expect(isStaleClaim(claim, now)).toBe(true);
  });

  it("keeps a claim that may still be generating", () => {
    expect(isStaleClaim({ ...claim, createdAt: ago(staleClaimMilliseconds - 1) }, now)).toBe(false);
  });

  it("keeps silence rows and rows with a text", () => {
    expect(isStaleClaim({ ...claim, level: "silence" }, now)).toBe(false);
    expect(isStaleClaim({ ...claim, text: "Complimenti." }, now)).toBe(false);
    expect(isStaleClaim({ ...claim, text: "Complimenti.", sent: true }, now)).toBe(false);
  });
});

describe("followsAnotherMealNotification", () => {
  const slot = mealSlot("lunch");

  it("is true right after another meal's notification", () => {
    expect(followsAnotherMealNotification(slot, [{ slot: mealSlot("breakfast"), createdAt: ago(60_000) }], now)).toBe(
      true,
    );
  });

  it("ignores old meal notifications, other slots and the same slot", () => {
    expect(
      followsAnotherMealNotification(
        slot,
        [
          { slot: mealSlot("breakfast"), createdAt: ago(mealNotificationSpacingMilliseconds) },
          { slot: "evening", createdAt: ago(60_000) },
          { slot: null, createdAt: ago(60_000) },
          { slot, createdAt: ago(60_000) },
        ],
        now,
      ),
    ).toBe(false);
  });
});
