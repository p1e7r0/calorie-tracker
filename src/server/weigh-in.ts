import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { after } from "next/server";
import { database } from "@/db";
import { measurement } from "@/db/schema";
import { describeWeightTrend } from "@/lib/claude-connector";
import { todayIsoDate } from "@/lib/nutrition/days";
import { runCoachWeighIn } from "./coach";
import {
  insertMeasurementOnce,
  listMeasurements,
  type MeasurementInput,
  type MeasurementOrigin,
} from "./measurements";

export type WeighInSkipReason = "same_instant" | "same_weight" | "already_weighed";

export type WeighInOrigin = MeasurementOrigin & { firstOfDayOnly?: boolean };

async function findMeasurement(userId: string, ...conditions: Parameters<typeof and>) {
  const [row] = await database
    .select({ id: measurement.id })
    .from(measurement)
    .where(and(eq(measurement.userId, userId), ...conditions))
    .orderBy(asc(measurement.createdAt))
    .limit(1);
  return row?.id ?? null;
}

async function findSkipped(userId: string, input: Omit<MeasurementInput, "id">, origin?: WeighInOrigin) {
  if (origin?.measuredAt) {
    const id = await findMeasurement(
      userId,
      eq(measurement.source, origin.source),
      eq(measurement.measuredAt, origin.measuredAt),
    );
    if (id) return { id, reason: "same_instant" as const };
  }
  const sameWeight = await findMeasurement(
    userId,
    eq(measurement.measuredOn, input.measuredOn),
    eq(measurement.weightKg, input.weightKg),
  );
  if (sameWeight) return { id: sameWeight, reason: "same_weight" as const };
  if (origin?.firstOfDayOnly) {
    const id = await findMeasurement(
      userId,
      eq(measurement.measuredOn, input.measuredOn),
      eq(measurement.source, origin.source),
    );
    if (id) return { id, reason: "already_weighed" as const };
  }
  return null;
}

export async function weightTrend(userId: string) {
  const measurements = await listMeasurements(userId);
  return describeWeightTrend(
    measurements.map((row) => ({ day: row.measuredOn, value: row.weightKg })),
    todayIsoDate(),
  );
}

export async function logWeighIn(userId: string, input: Omit<MeasurementInput, "id">, origin?: WeighInOrigin) {
  const skipped = await findSkipped(userId, input, origin);
  const createdId = skipped ? null : await insertMeasurementOnce(userId, input, origin);
  const lostRace = skipped || createdId ? null : await findSkipped(userId, input, origin);
  const measurementId = createdId ?? skipped?.id ?? lostRace?.id;
  if (!measurementId) throw new Error("Misurazione non salvata.");
  if (createdId) after(() => runCoachWeighIn(userId, input.measuredOn));
  return {
    logged: Boolean(createdId),
    skipped: createdId ? null : (skipped ?? lostRace)!.reason,
    measurementId,
    day: input.measuredOn,
    weightKg: input.weightKg,
    trend: await weightTrend(userId),
  };
}
