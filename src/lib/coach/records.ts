import { addDays } from "../nutrition/days";

export const minimumRecordHistoryDays = 14;

type DailyTotal = { day: string; kcal: number; protein: number };

export function longestProteinStreakBefore(
  today: string,
  dailyTotals: readonly DailyTotal[],
  targetProteinG: number,
  incompleteDays: readonly string[] = [],
) {
  const skipped = new Set(incompleteDays);
  const days = dailyTotals
    .filter((totals) => totals.day < today && !skipped.has(totals.day))
    .toSorted((first, second) => first.day.localeCompare(second.day));
  let longest = 0;
  let current = 0;
  let previousDay: string | null = null;
  for (const totals of days) {
    let next = previousDay === null ? null : addDays(previousDay, 1);
    while (next !== null && next < totals.day && skipped.has(next)) next = addDays(next, 1);
    const consecutive = next === totals.day;
    current = totals.protein >= targetProteinG ? (consecutive ? current + 1 : 1) : 0;
    longest = Math.max(longest, current);
    previousDay = totals.day;
  }
  return longest;
}

export function coachRecords({
  today,
  dailyTotals,
  targetProteinG,
  currentStreakDays,
  incompleteDays = [],
}: {
  today: string;
  dailyTotals: readonly DailyTotal[];
  targetProteinG: number;
  currentStreakDays: number;
  incompleteDays?: readonly string[];
}) {
  const skipped = new Set(incompleteDays);
  const past = dailyTotals.filter((totals) => totals.day < today && !skipped.has(totals.day) && totals.kcal > 0);
  const todayTotals = dailyTotals.find((totals) => totals.day === today);
  if (past.length < minimumRecordHistoryDays || !todayTotals) {
    return { proteine_massime: false, kcal_massime: false, serie_piu_lunga: false };
  }
  const longest = longestProteinStreakBefore(today, dailyTotals, targetProteinG, incompleteDays);
  return {
    proteine_massime: todayTotals.protein > Math.max(...past.map((totals) => totals.protein)),
    kcal_massime: todayTotals.kcal > Math.max(...past.map((totals) => totals.kcal)),
    serie_piu_lunga: currentStreakDays > longest && currentStreakDays >= 3,
  };
}

export function lastTwoWeeks(today: string, dailyTotals: readonly DailyTotal[], incompleteDays: readonly string[] = []) {
  const skipped = new Set(incompleteDays);
  const byDay = new Map(dailyTotals.map((totals) => [totals.day, totals]));
  const days = [];
  for (let offset = 14; offset >= 1; offset -= 1) {
    const day = addDays(today, -offset);
    const totals = byDay.get(day);
    days.push({
      giorno: day,
      kcal: totals && !skipped.has(day) ? Math.round(totals.kcal) : null,
      proteine_g: totals && !skipped.has(day) ? Math.round(totals.protein) : null,
    });
  }
  return days;
}
