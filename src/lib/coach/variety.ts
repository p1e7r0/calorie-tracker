import { addDays, daysBetween } from "../nutrition/days";
import { isoWeekday } from "../reminders";

export const coachTones = ["secco", "deluso", "finto_entusiasta"] as const;
export type CoachTone = (typeof coachTones)[number];

export const coachLengths = ["tre_parole", "una_frase", "due_frasi", "paragrafetto"] as const;
export type CoachLength = (typeof coachLengths)[number];

const lengthWeights: Record<CoachLength, number> = { tre_parole: 0.15, una_frase: 0.45, due_frasi: 0.3, paragrafetto: 0.1 };

export const weeklyFormats = ["pagella", "premiazione", "rapporto_disciplinare", "processo"] as const;
export type WeeklyFormat = (typeof weeklyFormats)[number];

export const callbackProbability = 0.15;
export const rejectionDays = 14;

export function pickDifferent<T extends string>(choices: readonly T[], previous: string | null, random: number): T {
  const pool = choices.filter((choice) => choice !== previous);
  return pool[Math.min(pool.length - 1, Math.floor(random * pool.length))];
}

export function pickLength(random: number): CoachLength {
  let threshold = 0;
  for (const length of coachLengths) {
    threshold += lengthWeights[length];
    if (random < threshold) return length;
  }
  return "una_frase";
}

const fixedHolidays: Record<string, string> = {
  "01-01": "Capodanno",
  "01-06": "Epifania",
  "03-19": "San Giuseppe",
  "05-01": "Festa del lavoro",
  "06-29": "San Pietro e Paolo",
  "08-01": "Festa nazionale svizzera",
  "08-15": "Ferragosto",
  "11-01": "Ognissanti",
  "12-08": "Immacolata",
  "12-24": "Vigilia di Natale",
  "12-25": "Natale",
  "12-26": "Santo Stefano",
  "12-31": "San Silvestro",
};

export function easterSunday(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function holidayName(isoDate: string): string | null {
  const fixed = fixedHolidays[isoDate.slice(5)];
  if (fixed) return fixed;
  const easter = easterSunday(Number(isoDate.slice(0, 4)));
  if (isoDate === easter) return "Pasqua";
  if (isoDate === addDays(easter, 1)) return "Pasquetta";
  if (isoDate === addDays(easter, 39)) return "Ascensione";
  if (isoDate === addDays(easter, 50)) return "Lunedì di Pentecoste";
  return null;
}

export type DayPart = "mattina" | "pranzo" | "pomeriggio" | "sera" | "notte";

export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 11) return "mattina";
  if (hour >= 11 && hour < 15) return "pranzo";
  if (hour >= 15 && hour < 19) return "pomeriggio";
  if (hour >= 19 && hour < 23) return "sera";
  return "notte";
}

const weekdayNames = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"];

export function timeContext(isoDate: string, hour: number) {
  const weekday = isoWeekday(isoDate);
  return {
    giorno_della_settimana: weekdayNames[weekday - 1],
    weekend: weekday >= 6,
    festivita: holidayName(isoDate),
    fascia: dayPart(hour),
  };
}

export type PastEntry = { day: string; label: string; kcal: number; fat: number };

export function pastSins(entries: readonly PastEntry[], today: string, limit = 5) {
  return entries
    .filter((entry) => entry.day < today && entry.day >= addDays(today, -13))
    .toSorted((first, second) => second.kcal - first.kcal)
    .slice(0, limit)
    .map((entry) => ({
      giorno: weekdayNames[isoWeekday(entry.day) - 1],
      giorni_fa: daysBetween(entry.day, today),
      nome: entry.label,
      kcal: Math.round(entry.kcal),
      grassi_g: Math.round(entry.fat),
    }));
}

export type CoachVariety = {
  tono?: CoachTone;
  lunghezza?: CoachLength;
  formato_resoconto?: WeeklyFormat;
  richiamo_tormentone?: boolean;
  contesto: ReturnType<typeof timeContext>;
  peccati_recenti: ReturnType<typeof pastSins>;
  ultimi_14_giorni?: { giorno: string; kcal: number | null; proteine_g: number | null }[];
  record?: { proteine_massime: boolean; kcal_massime: boolean; serie_piu_lunga: boolean };
};

export function stableFraction(key: string) {
  let hash = 2166136261;
  for (const character of key) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

export function skipsMeal(userId: string, day: string, meal: string, probability: number) {
  return stableFraction(`${userId}:${day}:${meal}`) < probability;
}

export function unannouncedRecords(
  records: { proteine_massime: boolean; kcal_massime: boolean; serie_piu_lunga: boolean },
  announcedToday: readonly unknown[],
) {
  const announced = (key: keyof typeof records) =>
    announcedToday.some((value) => (value as Partial<typeof records> | null)?.[key] === true);
  return {
    proteine_massime: records.proteine_massime && !announced("proteine_massime"),
    kcal_massime: records.kcal_massime && !announced("kcal_massime"),
    serie_piu_lunga: records.serie_piu_lunga && !announced("serie_piu_lunga"),
  };
}
