import { parseArgs } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import {
  buildCoachInput,
  type CoachFoodEntry,
  type CoachFormat,
  type CoachMessageKind,
  coachFormats,
} from "../src/lib/coach/input";
import { coachSystemPrompt } from "../src/lib/coach/prompt";
import type { RechargeState } from "../src/lib/coach/recharge";
import { coachRecords, lastTwoWeeks } from "../src/lib/coach/records";
import { cleanCoachText } from "../src/lib/coach/text";
import {
  callbackProbability,
  type CoachTone,
  coachTones,
  pastSins,
  pickDifferent,
  pickLength,
  timeContext,
  type WeeklyFormat,
  weeklyFormats,
} from "../src/lib/coach/variety";
import type { CoachLevel } from "../src/lib/coach/level";
import { addDays, todayIsoDate } from "../src/lib/nutrition/days";
import type { MealType } from "../src/lib/nutrition/meals";
import { weeklyBudget } from "../src/lib/nutrition/weekly-budget";

const { values } = parseArgs({
  options: { count: { type: "string", default: "20" }, model: { type: "string" } },
});
const count = Math.max(1, Math.min(60, Number(values.count)));
const model = values.model ?? process.env.COACH_MODEL ?? "claude-opus-5-5";
if (!process.env.ANTHROPIC_API_KEY) {
  console.error("Manca ANTHROPIC_API_KEY: lancia con tsx --env-file=.env.local");
  process.exit(1);
}
const anthropic = new Anthropic();

const today = todayIsoDate();
const targets = { kcal: 1700, proteinG: 140 };
const food = (meal: MealType, label: string, grams: number, kcal: number, protein: number, carbs: number, fat: number) =>
  ({ meal, label, grams, servings: null, kcal, protein, carbs, fat }) satisfies CoachFoodEntry;

const scenarios: { name: string; kind: CoachMessageKind; hour: number; meal: MealType | null; foods: CoachFoodEntry[] }[] = [
  {
    name: "patatine a pranzo",
    kind: "notification",
    hour: 13,
    meal: "lunch",
    foods: [
      food("breakfast", "Skyr bianco", 250, 160, 27, 10, 0.5),
      food("lunch", "Patatine chips", 100, 536, 6, 53, 34),
      food("lunch", "Birra lager", 500, 215, 2, 18, 0),
    ],
  },
  {
    name: "giornata pulita",
    kind: "notification",
    hour: 21,
    meal: null,
    foods: [
      food("breakfast", "Yogurt greco 0%", 300, 170, 30, 12, 0),
      food("lunch", "Petto di pollo", 200, 220, 46, 0, 3),
      food("lunch", "Riso basmati cotto", 150, 195, 4, 42, 0.5),
      food("dinner", "Merluzzo", 250, 205, 45, 0, 2),
      food("dinner", "Zucchine", 300, 60, 4, 8, 1),
    ],
  },
  {
    name: "sforamento a cena",
    kind: "notification",
    hour: 21,
    meal: "dinner",
    foods: [
      food("breakfast", "Cornetto alla crema", 90, 380, 6, 42, 20),
      food("lunch", "Lasagna", 400, 680, 32, 56, 34),
      food("dinner", "Pizza margherita", 350, 900, 36, 110, 30),
      food("dinner", "Tiramisù", 150, 450, 7, 45, 26),
    ],
  },
  {
    name: "colazione e basta",
    kind: "notification",
    hour: 9,
    meal: "breakfast",
    foods: [food("breakfast", "Biscotti frollini", 60, 290, 4, 42, 12), food("breakfast", "Cappuccino", 200, 90, 6, 9, 3)],
  },
  { name: "pesata", kind: "weigh_in", hour: 7, meal: null, foods: [] },
  {
    name: "resoconto",
    kind: "weekly_report",
    hour: 19,
    meal: null,
    foods: [food("dinner", "Patatine chips", 100, 536, 6, 53, 34)],
  },
];

function history(seed: number) {
  let state = seed;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 30 }, (_, index) => ({
    day: addDays(today, index - 30),
    kcal: 1400 + Math.round(random() * 900),
    protein: 90 + Math.round(random() * 70),
  }));
}

const recharge: RechargeState = {
  status: "locked",
  sinceDay: addDays(today, -6),
  bankedKcal: 180,
  missingKcal: 120,
  maintenanceKcal: 2200,
  bonusKcal: 0,
  dayKcal: 1880,
};
const levels: CoachLevel[] = ["normal", "normal", "normal", "fierce", "fierce", "jackpot"];
const pastEntries = [
  { day: addDays(today, -2), label: "Patatine chips", kcal: 536, fat: 34 },
  { day: addDays(today, -4), label: "Kebab", kcal: 950, fat: 45 },
  { day: addDays(today, -9), label: "Gelato", kcal: 420, fat: 22 },
];

async function main() {
  const sent: string[] = [];
  let previousFormat: string | null = null;
  let previousTone: string | null = null;
  let previousWeekly: string | null = null;

  for (let index = 0; index < count; index += 1) {
    const scenario = scenarios[index % scenarios.length];
    const dailyTotals = history(index + 7);
    const todayKcal = scenario.foods.reduce((sum, entry) => sum + entry.kcal, 0);
    const todayProtein = scenario.foods.reduce((sum, entry) => sum + entry.protein, 0);
    const totals = [...dailyTotals, { day: today, kcal: todayKcal, protein: todayProtein }];
    const isNotification = scenario.kind === "notification";
    const format: CoachFormat | null = isNotification ? pickDifferent(coachFormats, previousFormat, Math.random()) : null;
    const tone: CoachTone | undefined = scenario.kind !== "weekly_report" ? pickDifferent(coachTones, previousTone, Math.random()) : undefined;
    const weeklyFormat: WeeklyFormat | undefined = scenario.kind === "weekly_report" ? pickDifferent(weeklyFormats, previousWeekly, Math.random()) : undefined;
    const level = levels[Math.floor(Math.random() * levels.length)];
    const streak = { days: 3, startDay: addDays(today, -2), todayReached: todayProtein >= targets.proteinG, milestone: null, brokenDays: null };
    const input = buildCoachInput({
      kind: scenario.kind,
      today,
      time: `${String(scenario.hour).padStart(2, "0")}:10`,
      targets,
      todayTotals: { kcal: todayKcal, protein: todayProtein },
      foods: scenario.foods,
      moment: isNotification ? (scenario.meal ? "dopo_pasto" : "sera") : null,
      justLoggedMeal: scenario.meal,
      format,
      variety: {
        ...(tone ? { tono: tone } : {}),
        ...(isNotification ? { lunghezza: pickLength(Math.random()), richiamo_tormentone: Math.random() < callbackProbability } : {}),
        ...(weeklyFormat ? { formato_resoconto: weeklyFormat } : {}),
        contesto: timeContext(today, scenario.hour),
        peccati_recenti: pastSins(pastEntries, today),
        ultimi_14_giorni: lastTwoWeeks(today, dailyTotals),
        record: coachRecords({ today, dailyTotals: totals, targetProteinG: targets.proteinG, currentStreakDays: streak.days }),
      },
      weekly: weeklyBudget({ day: today, targetKcal: targets.kcal, dailyKcal: totals }),
      recharge,
      streak,
      weight: {
        lastWeighIn: { day: today, kg: 81.4 },
        changeFromPrevious: { kg: 0.6, previousDay: addDays(today, -1) },
        average7Kg: 81.1,
        weeklyTrendKg: -0.3,
        weeklyRateKg: -0.3,
        trend: "down",
        likelyWater: true,
        target: { kg: 76, arrivalDay: addDays(today, 120), reason: "observed", shiftDays: 4 },
      },
      level,
      events: [],
      recentMessages: sent.slice(-40),
      rejectedMessages: [],
      report:
        scenario.kind === "weekly_report"
          ? {
              loggedDays: 7,
              averageKcal: 1850,
              averageProteinG: 118,
              proteinTargetDays: 2,
              rechargeDays: [],
              rechargeBonusKcal: 0,
              budget: weeklyBudget({ day: today, targetKcal: targets.kcal, dailyKcal: totals }),
              topFoods: [{ label: "Patatine chips", times: 3, kcal: 1608, protein: 18, carbs: 159, fat: 102 }],
            }
          : null,
    });
    previousFormat = format ?? previousFormat;
    previousTone = tone ?? previousTone;
    previousWeekly = weeklyFormat ?? previousWeekly;

    const message = await anthropic.messages.create({
      model,
      max_tokens: 16000,
      system: coachSystemPrompt({ name: "Pietro", targetKcal: targets.kcal, targetProteinG: targets.proteinG, targetWeightKg: 76 }),
      messages: [{ role: "user", content: JSON.stringify(input) }],
    });
    const raw = message.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
    const result = cleanCoachText(raw, scenario.kind);
    const text = result.status === "skip" ? "SKIP" : result.text;
    if (result.status !== "skip") sent.push(`${today} ${input.ora}: ${text}`);
    const labels = [scenario.name, level, format, tone, weeklyFormat, "lunghezza" in input ? input.lunghezza : null]
      .filter(Boolean)
      .join(" · ");
    console.log(`\n${index + 1}. [${labels}]\n${text}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
