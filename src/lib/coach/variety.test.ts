import { describe, expect, it } from "vitest";
import {
  dayPart,
  easterSunday,
  holidayName,
  pastSins,
  pickDifferent,
  pickLength,
  skipsMeal,
  stableFraction,
  timeContext,
  unannouncedRecords,
  weeklyFormats,
} from "./variety";

describe("pickDifferent", () => {
  it("never returns the previous choice", () => {
    for (const random of [0, 0.4, 0.999]) expect(pickDifferent(weeklyFormats, "pagella", random)).not.toBe("pagella");
  });
});

describe("pickLength", () => {
  it("maps the random draw onto the weighted lengths", () => {
    expect(pickLength(0)).toBe("tre_parole");
    expect(pickLength(0.3)).toBe("una_frase");
    expect(pickLength(0.7)).toBe("due_frasi");
    expect(pickLength(0.95)).toBe("paragrafetto");
  });
});

describe("holidays", () => {
  it("computes Easter and the movable feasts", () => {
    expect(easterSunday(2026)).toBe("2026-04-05");
    expect(easterSunday(2027)).toBe("2027-03-28");
    expect(holidayName("2026-04-06")).toBe("Pasquetta");
    expect(holidayName("2026-12-25")).toBe("Natale");
    expect(holidayName("2026-12-07")).toBeNull();
  });
});

describe("timeContext", () => {
  it("describes weekday, weekend, holiday and part of the day", () => {
    expect(timeContext("2026-12-06", 23)).toEqual({
      giorno_della_settimana: "domenica",
      weekend: true,
      festivita: null,
      fascia: "notte",
    });
    expect(dayPart(12)).toBe("pranzo");
  });
});

describe("pastSins", () => {
  it("keeps the heaviest entries of the previous two weeks", () => {
    const sins = pastSins(
      [
        { day: "2026-12-01", label: "Patatine", kcal: 540.4, fat: 34.2 },
        { day: "2026-12-06", label: "Pizza", kcal: 900, fat: 30 },
        { day: "2026-11-01", label: "Torta", kcal: 800, fat: 40 },
        { day: "2026-12-03", label: "Mela", kcal: 80, fat: 0 },
      ],
      "2026-12-06",
      1,
    );
    expect(sins).toEqual([{ giorno: "martedì", giorni_fa: 5, nome: "Patatine", kcal: 540, grassi_g: 34 }]);
  });
});

describe("skipsMeal", () => {
  it("gives the same answer for the same meal and spreads across meals", () => {
    expect(skipsMeal("user", "2026-12-06", "lunch", 0.3)).toBe(skipsMeal("user", "2026-12-06", "lunch", 0.3));
    const fractions = Array.from({ length: 400 }, (_, index) => stableFraction(`user:${index}:lunch`));
    const skipped = fractions.filter((fraction) => fraction < 0.3).length;
    expect(skipped).toBeGreaterThan(80);
    expect(skipped).toBeLessThan(160);
  });
});

describe("unannouncedRecords", () => {
  it("drops records already announced today", () => {
    const records = { proteine_massime: true, kcal_massime: true, serie_piu_lunga: false };
    expect(unannouncedRecords(records, [{ kcal_massime: true }, null])).toEqual({
      proteine_massime: true,
      kcal_massime: false,
      serie_piu_lunga: false,
    });
  });
});
