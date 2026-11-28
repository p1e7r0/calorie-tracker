import { z } from "zod";
import { bodyMetrics } from "./nutrition/body-metrics";
import { todayIsoDate } from "./nutrition/days";

export const weightIngestSource = "ha-xiaomi-scale";

const clockToleranceMs = 5 * 60_000;

const weightMetric = bodyMetrics.find((metric) => metric.key === "weightKg")!;

const outOfRange = `Il peso deve essere tra ${weightMetric.minimum} e ${weightMetric.maximum} kg.`;

const bodySchema = z.object({
  weightKg: z
    .number("weightKg deve essere un numero in kg.")
    .min(weightMetric.minimum, outOfRange)
    .max(weightMetric.maximum, outOfRange),
  measuredAt: z.iso.datetime({
    offset: true,
    error: "measuredAt deve essere una data ISO 8601 con fuso orario, per esempio 2026-11-28T07:15:00+01:00.",
  }),
  source: z.literal(weightIngestSource, `source deve essere "${weightIngestSource}".`),
});

export type WeightIngest = { weightKg: number; measuredAt: Date; measuredOn: string };

export function parseWeightIngest(
  body: unknown,
  now = new Date(),
): { ok: true; value: WeightIngest } | { ok: false; message: string } {
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    const message = body && typeof body === "object" ? parsed.error.issues[0]?.message : null;
    return { ok: false, message: message ?? "Invia un JSON con weightKg, measuredAt e source." };
  }
  const measuredAt = new Date(parsed.data.measuredAt);
  if (measuredAt.getTime() > now.getTime() + clockToleranceMs) {
    return { ok: false, message: "measuredAt non può essere nel futuro." };
  }
  return { ok: true, value: { weightKg: parsed.data.weightKg, measuredAt, measuredOn: todayIsoDate(measuredAt) } };
}
