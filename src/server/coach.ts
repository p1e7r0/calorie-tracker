import "server-only";
import { and, asc, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { after } from "next/server";
import { database } from "@/db";
import { coachMessage, diaryEntry, profile, pushSubscription, user } from "@/db/schema";
import {
  type CoachMessageKind,
  buildCoachInput,
  coachEvents,
  coachFormats,
  weeklyReportStats,
} from "@/lib/coach/input";
import { drawLevel, levelProbabilitiesFromEnvironment, resolveLevel } from "@/lib/coach/level";
import { coachSystemPrompt } from "@/lib/coach/prompt";
import { proteinStreak } from "@/lib/coach/streak";
import { cleanCoachText, coachTitles, notificationMaximumLength, shortenToLength } from "@/lib/coach/text";
import {
  callbackProbability,
  coachTones,
  pastSins,
  pickDifferent,
  pickLength,
  skipsMeal,
  timeContext,
  unannouncedRecords,
  weeklyFormats,
} from "@/lib/coach/variety";
import { coachRecords, lastTwoWeeks } from "@/lib/coach/records";
import { coachWeight } from "@/lib/coach/weight";
import { addDays, currentHour, currentTime, todayIsoDate } from "@/lib/nutrition/days";
import type { MealType } from "@/lib/nutrition/meals";
import { weeklyBudget } from "@/lib/nutrition/weekly-budget";
import { weekStart } from "@/lib/nutrition/weeks";
import { isoWeekday } from "@/lib/reminders";
import { isAiEnabled, writeCoachText } from "./ai";
import { listRejectedCoachTexts } from "./coach-history";
import { listIncompleteDays } from "./incomplete-days";
import { listMeasurements } from "./measurements";
import { isPushEnabled, sendPushToUsers } from "./push";
import { getRechargeState, listRechargeEvents } from "./recharge-days";
import { getDailyTotals } from "./statistics";

export const isCoachAvailable = isAiEnabled && isPushEnabled;

export const coachSlots = ["evening", "weekly"] as const;
export type CoachSlot = (typeof coachSlots)[number];

export const dailyNotificationLimit = 4;
const historyDays = 120;
const recentMessageCount = 40;
const coachedMeals: readonly MealType[] = ["breakfast", "lunch", "dinner"];
const mealSkipProbability = 0.3;
const mealDelayMilliseconds = { minimum: 30_000, maximum: 150_000 };
const levelProbabilities = levelProbabilitiesFromEnvironment(process.env);

const urls: Record<CoachMessageKind, string> = { notification: "/coach", weigh_in: "/coach", weekly_report: "/coach" };

export type CoachOutcome =
  | "sent"
  | "silence"
  | "skip"
  | "limit"
  | "duplicate"
  | "not-delivered"
  | "no-targets"
  | "disabled";

async function coachUsers(userIds?: readonly string[]) {
  const rows = await database
    .selectDistinct({ userId: profile.userId })
    .from(profile)
    .innerJoin(pushSubscription, eq(pushSubscription.userId, profile.userId))
    .where(
      userIds
        ? and(eq(profile.coachEnabled, true), inArray(profile.userId, [...userIds]))
        : eq(profile.coachEnabled, true),
    );
  return rows.map((row) => row.userId);
}

async function loadContext(userId: string, today: string) {
  const fromDay = addDays(today, -historyDays);
  const start = weekStart(today);
  const [
    [account],
    [settings],
    dailyTotals,
    incompleteDays,
    rechargeEvents,
    recharge,
    measurements,
    weekEntries,
    messages,
    rejectedTexts,
  ] = await Promise.all([
      database.select({ name: user.name }).from(user).where(eq(user.id, userId)),
      database.select().from(profile).where(eq(profile.userId, userId)),
      getDailyTotals(userId, today, historyDays + 1),
      listIncompleteDays(userId, fromDay, today),
      listRechargeEvents(userId, start, addDays(start, 6)),
      getRechargeState(userId, today),
      listMeasurements(userId),
      database
        .select({
          day: diaryEntry.day,
          meal: diaryEntry.meal,
          label: diaryEntry.label,
          grams: diaryEntry.grams,
          servings: diaryEntry.servings,
          kcal: diaryEntry.kcal,
          protein: diaryEntry.protein,
          carbs: diaryEntry.carbs,
          fat: diaryEntry.fat,
        })
        .from(diaryEntry)
        .where(and(eq(diaryEntry.userId, userId), gte(diaryEntry.day, addDays(today, -13)), lte(diaryEntry.day, today)))
        .orderBy(asc(diaryEntry.createdAt)),
      database
        .select()
        .from(coachMessage)
        .where(and(eq(coachMessage.userId, userId), gte(coachMessage.day, addDays(today, -14))))
        .orderBy(desc(coachMessage.createdAt)),
      listRejectedCoachTexts(userId),
    ]);
  return {
    name: account?.name.trim().split(/\s+/)[0] || "atleta",
    settings: settings ?? null,
    dailyTotals,
    incompleteDays,
    rechargeEvents,
    recharge,
    measurements,
    recentEntries: weekEntries,
    weekEntries: weekEntries.filter((entry) => entry.day >= start),
    todayEntries: weekEntries.filter((entry) => entry.day === today),
    messages,
    rejectedTexts,
  };
}

async function generateText(system: string, input: object, kind: CoachMessageKind) {
  const content = JSON.stringify(input);
  const first = cleanCoachText(await writeCoachText({ system, content }), kind);
  if (first.status !== "too-long") return first;
  const retry = cleanCoachText(
    await writeCoachText({
      system,
      content: `${content}\n\nLa versione precedente era lunga ${first.text.length} caratteri: «${first.text}». Riscrivila in massimo ${notificationMaximumLength} caratteri.`,
    }),
    kind,
  );
  if (retry.status !== "too-long") return retry;
  return { status: "ok" as const, text: shortenToLength(retry.text) };
}

export async function runCoach(
  userId: string,
  kind: CoachMessageKind,
  {
    slot = null,
    now = new Date(),
    justLoggedMeal = null,
  }: { slot?: string | null; now?: Date; justLoggedMeal?: MealType | null } = {},
): Promise<CoachOutcome> {
  if (!isCoachAvailable) return "disabled";
  const today = todayIsoDate(now);
  const context = await loadContext(userId, today);
  const { settings, messages } = context;
  if (!settings?.coachEnabled) return "disabled";
  if (!settings.targetKcal || !settings.targetProteinG) return "no-targets";

  const todaysMessages = messages.filter((message) => message.day === today);
  if (slot && todaysMessages.some((message) => message.slot === slot)) return "duplicate";
  if (kind === "weigh_in" && todaysMessages.some((message) => message.kind === "weigh_in")) {
    return "duplicate";
  }
  const notificationsToday = todaysMessages.filter((message) => message.sent && message.kind === "notification").length;
  if (kind === "notification" && notificationsToday >= dailyNotificationLimit) return "limit";

  const targets = { kcal: settings.targetKcal, proteinG: settings.targetProteinG };
  const totals = context.dailyTotals.find((row) => row.day === today);
  const todayTotals = { kcal: totals?.kcal ?? 0, protein: totals?.protein ?? 0 };
  const { recharge } = context;
  if (!recharge) return "no-targets";
  const streak = proteinStreak({
    today,
    dailyProtein: context.dailyTotals,
    targetProteinG: targets.proteinG,
    incompleteDays: context.incompleteDays,
  });
  const sentMessages = messages.filter((message) => message.sent);
  const weight = coachWeight({
    weights: context.measurements.map((row) => ({ day: row.measuredOn, value: row.weightKg })),
    today,
    targetKg: settings.targetWeightKg,
    plannedWeeklyRateKg: settings.weeklyRateKg,
    previousArrivalDay: sentMessages.find((message) => message.arrivalDay)?.arrivalDay ?? null,
  });
  const events = coachEvents({
    kind,
    today,
    todayKcal: todayTotals.kcal,
    targetKcal: targets.kcal,
    recharge,
    streak,
    deliveredKeys: new Set(sentMessages.flatMap((message) => message.eventKeys)),
  });
  const level = resolveLevel({
    drawn: drawLevel(levelProbabilities, Math.random()),
    events,
    allowSilence: kind === "notification",
  });
  const previousValue = (field: string) =>
    messages
      .map((message) => (message.input as Record<string, unknown> | null)?.[field])
      .find((value): value is string => typeof value === "string") ?? null;
  const previousFormat = previousValue("formato");
  const isNotification = kind === "notification";
  const input = buildCoachInput({
    kind,
    today,
    time: currentTime(now),
    targets,
    todayTotals,
    foods: context.todayEntries,
    moment: kind === "notification" ? (justLoggedMeal ? "dopo_pasto" : "sera") : null,
    justLoggedMeal,
    format: isNotification ? pickDifferent(coachFormats, previousFormat, Math.random()) : null,
    variety: {
      ...(kind !== "weekly_report" ? { tono: pickDifferent(coachTones, previousValue("tono"), Math.random()) } : {}),
      ...(isNotification
        ? { lunghezza: pickLength(Math.random()), richiamo_tormentone: Math.random() < callbackProbability }
        : {}),
      ...(kind === "weekly_report"
        ? { formato_resoconto: pickDifferent(weeklyFormats, previousValue("formato_resoconto"), Math.random()) }
        : {}),
      contesto: timeContext(today, currentHour(now)),
      peccati_recenti: pastSins(context.recentEntries, today),
      ultimi_14_giorni: lastTwoWeeks(today, context.dailyTotals, context.incompleteDays),
      record: unannouncedRecords(
        coachRecords({
          today,
          dailyTotals: context.dailyTotals,
          targetProteinG: targets.proteinG,
          currentStreakDays: streak.days,
          incompleteDays: context.incompleteDays,
        }),
        todaysMessages
          .filter((message) => message.sent)
          .map((message) => (message.input as { record?: unknown } | null)?.record ?? null),
      ),
    },
    weekly: weeklyBudget({
      day: today,
      targetKcal: targets.kcal,
      dailyKcal: context.dailyTotals,
      incompleteDays: context.incompleteDays,
    }),
    recharge,
    streak,
    weight,
    level,
    events,
    recentMessages: sentMessages
      .slice(0, recentMessageCount)
      .reverse()
      .map((message) => `${message.day} ${currentTime(message.createdAt)}: ${message.text ?? ""}`),
    rejectedMessages: context.rejectedTexts,
    report:
      kind === "weekly_report"
        ? weeklyReportStats({
            today,
            targetKcal: targets.kcal,
            targetProteinG: targets.proteinG,
            dailyTotals: context.dailyTotals,
            incompleteDays: context.incompleteDays,
            rechargeEvents: context.rechargeEvents,
            weekEntries: context.weekEntries,
          })
        : null,
  });
  const [claimed] = await database
    .insert(coachMessage)
    .values({ userId, kind, day: today, slot: slot ?? (kind === "weigh_in" ? "weigh-in" : null), level, input })
    .onConflictDoNothing()
    .returning({ id: coachMessage.id });
  if (!claimed) return "duplicate";
  if (level === "silence") return "silence";
  try {
    return await deliverCoachMessage({ userId, claimedId: claimed.id, context, targets, settings, input, kind, events, weight });
  } catch (error) {
    await database.delete(coachMessage).where(eq(coachMessage.id, claimed.id));
    throw error;
  }
}

async function deliverCoachMessage({
  userId,
  claimedId,
  context,
  targets,
  settings,
  input,
  kind,
  events,
  weight,
}: {
  userId: string;
  claimedId: string;
  context: { name: string };
  targets: { kcal: number; proteinG: number };
  settings: { targetWeightKg: number | null };
  input: object;
  kind: CoachMessageKind;
  events: readonly { key: string }[];
  weight: { target: { arrivalDay: string | null } | null };
}): Promise<CoachOutcome> {
  const system = coachSystemPrompt({
    name: context.name,
    targetKcal: targets.kcal,
    targetProteinG: targets.proteinG,
    targetWeightKg: settings.targetWeightKg,
  });
  const result = await generateText(system, input, kind);
  if (result.status === "skip") return "skip";
  const delivery = await sendPushToUsers([userId], () => ({
    title: coachTitles[kind],
    body: result.text,
    url: urls[kind],
  }));
  const sent = delivery.sent > 0;
  await database
    .update(coachMessage)
    .set({
      text: result.text,
      sent,
      eventKeys: sent ? events.map((event) => event.key) : [],
      arrivalDay: weight.target?.arrivalDay ?? null,
    })
    .where(eq(coachMessage.id, claimedId));
  return sent ? "sent" : "not-delivered";
}

export async function runCoachSlot(slot: CoachSlot, now = new Date()) {
  const kind: CoachMessageKind = slot === "weekly" ? "weekly_report" : "notification";
  if (!isCoachAvailable) return { users: 0, outcomes: {} };
  if (kind === "weekly_report" && isoWeekday(todayIsoDate(now)) !== 7) return { users: 0, outcomes: {} };
  const userIds = await coachUsers();
  const outcomes: Record<string, number> = {};
  for (const userId of userIds) {
    let outcome: CoachOutcome | "error";
    try {
      outcome = await runCoach(userId, kind, { slot, now });
    } catch (error) {
      console.error("Coach message failed", error instanceof Error ? error.message : error);
      outcome = "error";
    }
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
  }
  return { users: userIds.length, outcomes };
}

export async function runCoachWeighIn(userId: string, measuredOn: string) {
  if (!isCoachAvailable || measuredOn !== todayIsoDate()) return;
  try {
    if ((await coachUsers([userId])).length === 0) return;
    await runCoach(userId, "weigh_in");
  } catch (error) {
    console.error("Coach weigh-in message failed", error instanceof Error ? error.message : error);
  }
}

export function scheduleMealCoach(userId: string, day: string, meal: MealType) {
  if (!isCoachAvailable || !coachedMeals.includes(meal) || day !== todayIsoDate()) return;
  if (skipsMeal(userId, day, meal, mealSkipProbability)) return;
  const delay =
    mealDelayMilliseconds.minimum + Math.random() * (mealDelayMilliseconds.maximum - mealDelayMilliseconds.minimum);
  after(async () => {
    await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      if ((await coachUsers([userId])).length === 0) return;
      await runCoach(userId, "notification", { slot: `meal-${meal}`, justLoggedMeal: meal });
    } catch (error) {
      console.error("Coach meal message failed", error instanceof Error ? error.message : error);
    }
  });
}
