import { describe, expect, it } from "vitest";
import { addDays } from "../nutrition/days";
import { coachRecords, lastTwoWeeks, longestProteinStreakBefore } from "./records";

const today = "2026-12-06";
const history = (count: number, protein: (index: number) => number, kcal = () => 1700) =>
  Array.from({ length: count }, (_, index) => ({ day: addDays(today, index - count), kcal: kcal(), protein: protein(index) }));

describe("longestProteinStreakBefore", () => {
  it("counts consecutive days over the target and skips incomplete days", () => {
    const days = history(6, (index) => (index === 2 ? 50 : 150));
    expect(longestProteinStreakBefore(today, days, 140)).toBe(3);
    expect(longestProteinStreakBefore(today, days.filter((_, index) => index !== 2), 140, [days[2].day])).toBe(5);
  });
});

describe("coachRecords", () => {
  it("needs two weeks of history", () => {
    const records = coachRecords({ today, dailyTotals: history(5, () => 100), targetProteinG: 140, currentStreakDays: 0 });
    expect(records).toEqual({ proteine_massime: false, kcal_massime: false, serie_piu_lunga: false });
  });

  it("flags today's highs and a record streak", () => {
    const past = history(20, (index) => (index >= 16 ? 150 : 100));
    const records = coachRecords({
      today,
      dailyTotals: [...past, { day: today, kcal: 3200, protein: 190 }],
      targetProteinG: 140,
      currentStreakDays: 5,
    });
    expect(records).toEqual({ proteine_massime: true, kcal_massime: true, serie_piu_lunga: true });
  });
});

describe("lastTwoWeeks", () => {
  it("lists the fourteen days before today with gaps as null", () => {
    const days = lastTwoWeeks(today, [{ day: "2026-12-05", kcal: 1800.4, protein: 120.6 }]);
    expect(days).toHaveLength(14);
    expect(days[0].giorno).toBe("2026-11-22");
    expect(days[13]).toEqual({ giorno: "2026-12-05", kcal: 1800, proteine_g: 121 });
    expect(days[12].kcal).toBeNull();
  });
});
