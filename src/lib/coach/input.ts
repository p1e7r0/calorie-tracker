import { addDays, daysBetween, formatDayWithArticle } from "../nutrition/days";
import { type MealType, mealLabels } from "../nutrition/meals";
import { type WeeklyBudget, weeklyBudget } from "../nutrition/weekly-budget";
import { weekStart } from "../nutrition/weeks";
import { type CoachEvent, type CoachLevel, coachLevelLabels } from "./level";
import {
  isRechargeAvailable,
  type RechargeEvent,
  rechargeAllowanceKcal,
  type RechargeState,
  type RechargeStatus,
} from "./recharge";
import type { ProteinStreak } from "./streak";
import type { CoachVariety } from "./variety";
import type { ArrivalReason, CoachWeight, WeightTrendDirection } from "./weight";

export const coachMessageKinds = ["notification", "weigh_in", "weekly_report"] as const;
export type CoachMessageKind = (typeof coachMessageKinds)[number];

const kindLabels: Record<CoachMessageKind, string> = {
  notification: "notifica",
  weigh_in: "pesata",
  weekly_report: "resoconto_settimanale",
};

const rechargeLabels: Record<RechargeStatus, string> = {
  locked: "bloccata",
  unlocked: "sbloccata",
  postponed: "sbloccata, rimandata a domani",
  active: "attiva oggi",
  declined: "rifiutata oggi",
};

const trendLabels: Record<WeightTrendDirection, string> = { down: "in calo", stable: "stabile", up: "in salita" };

const arrivalNotes: Record<ArrivalReason, string | null> = {
  observed: null,
  "not-enough-data": "pesate insufficienti per calcolare il ritmo reale",
  stalled: "peso fermo nelle ultime settimane: al ritmo attuale non arriva",
  "moving-away": "il peso si sta allontanando dall'obiettivo: al ritmo attuale non arriva",
  reached: "obiettivo raggiunto",
  "no-data": "nessuna pesata",
};

const eventLabels: Record<CoachEvent["kind"], string> = {
  overshoot: "sforamento senza ricarica",
  streak_broken: "serie interrotta",
  streak_milestone: "traguardo della serie",
  recharge_unlocked: "ricarica appena sbloccata",
};

export const coachFormats = [
  "battuta_secca",
  "domanda_retorica",
  "rapporto_militare",
  "confronto_assurdo",
  "finta_ammirazione",
  "sentenza",
] as const;
export type CoachFormat = (typeof coachFormats)[number];

export type CoachFoodEntry = {
  meal: MealType;
  label: string;
  grams: number | null;
  servings: number | null;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
};

export type CoachFoodTotal = { label: string; times: number; kcal: number; protein: number; carbs: number; fat: number };

export function topFoodsByKcal(entries: readonly Omit<CoachFoodEntry, "meal">[], limit = 5): CoachFoodTotal[] {
  const totals = new Map<string, CoachFoodTotal>();
  for (const entry of entries) {
    const total = totals.get(entry.label) ?? { label: entry.label, times: 0, kcal: 0, protein: 0, carbs: 0, fat: 0 };
    total.times += 1;
    total.kcal += entry.kcal;
    total.protein += entry.protein;
    total.carbs += entry.carbs;
    total.fat += entry.fat;
    totals.set(entry.label, total);
  }
  return [...totals.values()].sort((first, second) => second.kcal - first.kcal).slice(0, limit);
}

export function coachEvents({
  kind,
  today,
  todayKcal,
  targetKcal,
  recharge,
  streak,
  deliveredKeys,
}: {
  kind: CoachMessageKind;
  today: string;
  todayKcal: number;
  targetKcal: number;
  recharge: RechargeState;
  streak: ProteinStreak;
  deliveredKeys: ReadonlySet<string>;
}): CoachEvent[] {
  if (kind !== "notification") return [];
  const events: CoachEvent[] = [];
  if (todayKcal > rechargeAllowanceKcal(recharge, targetKcal))
    events.push({ kind: "overshoot", key: `overshoot:${today}` });
  const once: CoachEvent[] = [];
  if (streak.brokenDays !== null) once.push({ kind: "streak_broken", key: `streak-broken:${today}` });
  if (streak.milestone !== null && streak.startDay !== null) {
    once.push({ kind: "streak_milestone", key: `streak-milestone:${streak.startDay}:${streak.milestone}` });
  }
  if (isRechargeAvailable(recharge))
    once.push({ kind: "recharge_unlocked", key: `recharge-unlocked:${recharge.sinceDay}` });
  return [...events, ...once.filter((event) => !deliveredKeys.has(event.key))];
}

export type WeeklyReportStats = {
  loggedDays: number;
  averageKcal: number | null;
  averageProteinG: number | null;
  proteinTargetDays: number;
  rechargeDays: string[];
  rechargeBonusKcal: number;
  budget: WeeklyBudget;
  topFoods: CoachFoodTotal[];
};

export function weeklyReportStats({
  today,
  targetKcal,
  targetProteinG,
  dailyTotals,
  incompleteDays,
  rechargeEvents,
  weekEntries = [],
}: {
  today: string;
  targetKcal: number;
  targetProteinG: number;
  dailyTotals: readonly { day: string; kcal: number; protein: number }[];
  incompleteDays: readonly string[];
  rechargeEvents: readonly RechargeEvent[];
  weekEntries?: readonly Omit<CoachFoodEntry, "meal">[];
}): WeeklyReportStats {
  const start = weekStart(today);
  const excluded = new Set(incompleteDays);
  const week = dailyTotals.filter((totals) => totals.day >= start && totals.day <= today && !excluded.has(totals.day));
  const budget = weeklyBudget({ day: today, targetKcal, dailyKcal: dailyTotals, incompleteDays });
  const recharges = rechargeEvents.filter(
    (event) => event.outcome === "used" && event.day >= start && event.day <= addDays(start, 6),
  );
  const averageOf = (read: (totals: (typeof week)[number]) => number) =>
    week.length === 0 ? null : week.reduce((sum, totals) => sum + read(totals), 0) / week.length;
  return {
    loggedDays: week.length,
    averageKcal: averageOf((totals) => totals.kcal),
    averageProteinG: averageOf((totals) => totals.protein),
    proteinTargetDays: week.filter((totals) => totals.protein >= targetProteinG).length,
    rechargeDays: recharges.map((event) => event.day),
    rechargeBonusKcal: recharges.reduce((sum, event) => sum + event.bonusKcal, 0),
    budget,
    topFoods: topFoodsByKcal(weekEntries),
  };
}

export type CoachSnapshot = {
  kind: CoachMessageKind;
  today: string;
  time: string;
  targets: { kcal: number; proteinG: number };
  todayTotals: { kcal: number; protein: number };
  foods: readonly CoachFoodEntry[];
  moment: "dopo_pasto" | "sera" | null;
  justLoggedMeal: MealType | null;
  format: CoachFormat | null;
  variety: CoachVariety | null;
  weekly: WeeklyBudget;
  recharge: RechargeState;
  streak: ProteinStreak;
  weight: CoachWeight;
  level: CoachLevel;
  events: readonly CoachEvent[];
  recentMessages: readonly string[];
  rejectedMessages: readonly string[];
  report: WeeklyReportStats | null;
};

const roundKcal = (value: number) => Math.round(value);
const roundGrams = (value: number) => Math.round(value);
const roundKg = (value: number) => Math.round(value * 10) / 10;

function foodInput(entry: CoachFoodEntry) {
  return {
    pasto: mealLabels[entry.meal].toLowerCase(),
    nome: entry.label,
    grammi: entry.grams === null ? null : roundGrams(entry.grams),
    porzioni: entry.servings,
    kcal: roundKcal(entry.kcal),
    proteine_g: roundGrams(entry.protein),
    carboidrati_g: roundGrams(entry.carbs),
    grassi_g: roundGrams(entry.fat),
  };
}

function weightInput(weight: CoachWeight, today: string) {
  const target = weight.target;
  return {
    peso: {
      ultima_pesata: weight.lastWeighIn
        ? { kg: roundKg(weight.lastWeighIn.kg), giorni_fa: daysBetween(weight.lastWeighIn.day, today) }
        : null,
      variazione_dalla_pesata_precedente_kg: weight.changeFromPrevious ? roundKg(weight.changeFromPrevious.kg) : null,
      giorni_dalla_pesata_precedente:
        weight.changeFromPrevious && weight.lastWeighIn
          ? daysBetween(weight.changeFromPrevious.previousDay, weight.lastWeighIn.day)
          : null,
      media_7_giorni_kg: weight.average7Kg === null ? null : roundKg(weight.average7Kg),
      ritmo_settimanale_kg: weight.weeklyRateKg === null ? null : roundKg(weight.weeklyRateKg),
      media_7_giorni_rispetto_alla_settimana_prima_kg:
        weight.weeklyTrendKg === null ? null : roundKg(weight.weeklyTrendKg),
      trend: weight.trend === null ? null : trendLabels[weight.trend],
      probabile_acqua_glicogeno_sale: weight.likelyWater,
    },
    obiettivo_peso: target
      ? {
          kg: roundKg(target.kg),
          data_prevista: target.arrivalDay ? formatDayWithArticle(target.arrivalDay, today) : null,
          giorni_all_arrivo: target.arrivalDay ? daysBetween(today, target.arrivalDay) : null,
          spostamento_giorni_dall_ultima_volta: target.shiftDays,
          nota: arrivalNotes[target.reason],
        }
      : null,
  };
}

export function buildCoachInput(snapshot: CoachSnapshot) {
  const { targets, todayTotals, weekly, recharge, streak, report } = snapshot;
  return {
    tipo: kindLabels[snapshot.kind],
    ...(snapshot.moment ? { momento: snapshot.moment } : {}),
    ...(snapshot.format ? { formato: snapshot.format } : {}),
    ...(snapshot.variety ?? {}),
    ora: snapshot.time,
    oggi: {
      kcal: roundKcal(todayTotals.kcal),
      obiettivo_kcal: targets.kcal,
      kcal_massime_oggi: rechargeAllowanceKcal(recharge, targets.kcal),
      proteine_g: roundGrams(todayTotals.protein),
      obiettivo_proteine_g: targets.proteinG,
    },
    budget_settimanale: {
      kcal_residue: roundKcal(weekly.remainingKcal),
      giorni_rimasti: weekly.daysLeft,
      kcal_suggerite_oggi: weekly.suggestedTodayKcal,
    },
    ricarica: {
      stato: rechargeLabels[recharge.status],
      kcal_messe_da_parte: recharge.bankedKcal,
      kcal_massime_con_ricarica: recharge.dayKcal,
      kcal_mancanti_per_sbloccarla: recharge.missingKcal,
    },
    serie: {
      giorni_sopra_obiettivo_proteine: streak.days,
      obiettivo_proteine_raggiunto_oggi: streak.todayReached,
      traguardo: streak.milestone,
      serie_interrotta_ieri_giorni: streak.brokenDays,
    },
    cibi_oggi: snapshot.foods.map(foodInput),
    pasto_appena_registrato: snapshot.justLoggedMeal ? mealLabels[snapshot.justLoggedMeal].toLowerCase() : null,
    ...weightInput(snapshot.weight, snapshot.today),
    livello: coachLevelLabels[snapshot.level],
    eventi: snapshot.events.map((event) => eventLabels[event.kind]),
    ultimi_messaggi: snapshot.recentMessages,
    battute_bocciate: snapshot.rejectedMessages,
    ...(report
      ? {
          settimana: {
            giorni_registrati: report.loggedDays,
            media_kcal: report.averageKcal === null ? null : roundKcal(report.averageKcal),
            media_proteine_g: report.averageProteinG === null ? null : roundGrams(report.averageProteinG),
            giorni_sopra_obiettivo_proteine: report.proteinTargetDays,
            ricarica_usata: report.rechargeDays.length > 0,
            kcal_extra_ricarica: report.rechargeBonusKcal,
            budget_kcal: report.budget.budgetKcal,
            kcal_mangiate: roundKcal(report.budget.eatenKcal),
            kcal_residue_a_fine_settimana: roundKcal(report.budget.remainingKcal),
            cibi_piu_calorici: report.topFoods.map((food) => ({
              nome: food.label,
              volte: food.times,
              kcal: roundKcal(food.kcal),
              proteine_g: roundGrams(food.protein),
              carboidrati_g: roundGrams(food.carbs),
              grassi_g: roundGrams(food.fat),
            })),
          },
        }
      : {}),
  };
}

export type CoachInput = ReturnType<typeof buildCoachInput>;

const rebuildableInputFields: ReadonlySet<string> = new Set(["ultimi_messaggi", "ultimi_14_giorni"]);

export function storedCoachInput(input: CoachInput) {
  return Object.fromEntries(Object.entries(input).filter(([field]) => !rebuildableInputFields.has(field)));
}
