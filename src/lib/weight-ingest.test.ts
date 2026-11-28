import { describe, expect, it } from "vitest";
import { parseWeightIngest, weightIngestSource } from "./weight-ingest";

const now = new Date("2026-11-28T08:00:00Z");

function parse(overrides: Record<string, unknown>) {
  return parseWeightIngest(
    { weightKg: 80.05, measuredAt: "2026-11-28T07:15:00+01:00", source: weightIngestSource, ...overrides },
    now,
  );
}

function dayOf(measuredAt: string) {
  const result = parse({ measuredAt });
  if (!result.ok) throw new Error(result.message);
  return result.value.measuredOn;
}

describe("parseWeightIngest", () => {
  it("accepts a weigh-in and keeps the instant", () => {
    const result = parse({});
    expect(result).toEqual({
      ok: true,
      value: { weightKg: 80.05, measuredAt: new Date("2026-11-28T06:15:00Z"), measuredOn: "2026-11-28" },
    });
  });

  it("accepts the microseconds Home Assistant sends", () => {
    expect(dayOf("2026-11-28T06:15:00.123456+00:00")).toBe("2026-11-28");
  });

  it("accepts the limits of the range and rejects values outside it", () => {
    expect(parse({ weightKg: 25 }).ok).toBe(true);
    expect(parse({ weightKg: 400 }).ok).toBe(true);
    for (const weightKg of [24.9, 400.1, 0, -70]) {
      expect(parse({ weightKg })).toEqual({ ok: false, message: "Il peso deve essere tra 25 e 400 kg." });
    }
  });

  it("rejects a weight that is not a number", () => {
    for (const weightKg of ["80", null, undefined, Number.NaN]) {
      expect(parse({ weightKg })).toEqual({ ok: false, message: "weightKg deve essere un numero in kg." });
    }
  });

  it("rejects a date without time zone or that is not ISO", () => {
    for (const measuredAt of ["2026-11-28T07:15:00", "2026-11-28", "ieri", 1795000000, undefined]) {
      const result = parse({ measuredAt });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.message).toContain("measuredAt deve essere una data ISO 8601");
    }
  });

  it("rejects an instant in the future but tolerates a clock a few minutes ahead", () => {
    expect(parse({ measuredAt: "2026-11-28T08:04:00Z" }).ok).toBe(true);
    expect(parse({ measuredAt: "2026-11-28T08:06:00Z" })).toEqual({
      ok: false,
      message: "measuredAt non può essere nel futuro.",
    });
  });

  it("rejects another source", () => {
    expect(parse({ source: "app" })).toEqual({ ok: false, message: 'source deve essere "ha-xiaomi-scale".' });
  });

  it("rejects a body that is not an object", () => {
    for (const body of [null, "testo", 80, []]) {
      const result = parseWeightIngest(body, now);
      expect(result.ok).toBe(false);
    }
    expect(parseWeightIngest(null, now)).toEqual({
      ok: false,
      message: "Invia un JSON con weightKg, measuredAt e source.",
    });
  });
});

describe("day of the weigh-in in Europe/Rome", () => {
  it("moves to the next day at midnight in winter (UTC+1)", () => {
    expect(dayOf("2026-01-10T22:59:59Z")).toBe("2026-01-10");
    expect(dayOf("2026-01-10T23:00:00Z")).toBe("2026-01-11");
  });

  it("moves to the next day at midnight in summer (UTC+2)", () => {
    expect(dayOf("2026-07-10T21:59:59Z")).toBe("2026-07-10");
    expect(dayOf("2026-07-10T22:00:00Z")).toBe("2026-07-11");
  });

  it("uses the Italian day whatever offset the client sends", () => {
    expect(dayOf("2026-01-10T18:30:00-05:00")).toBe("2026-01-11");
    expect(dayOf("2026-01-11T00:30:00+01:00")).toBe("2026-01-11");
  });

  it("follows the change of hour", () => {
    expect(dayOf("2026-03-28T23:30:00Z")).toBe("2026-03-29");
    expect(dayOf("2026-03-29T21:30:00Z")).toBe("2026-03-29");
    expect(dayOf("2026-10-24T22:30:00Z")).toBe("2026-10-25");
    expect(dayOf("2026-10-25T22:30:00Z")).toBe("2026-10-25");
  });
});
