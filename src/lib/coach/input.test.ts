import { describe, expect, it } from "vitest";
import { weeklyBudget } from "../nutrition/weekly-budget";
import { buildCoachInput, coachEvents, storedCoachInput, topFoodsByKcal, weeklyReportStats } from "./input";
import { coachSystemPrompt } from "./prompt";
import type { RechargeState } from "./recharge";
import type { ProteinStreak } from "./streak";

const recharge = (status: RechargeState["status"]): RechargeState => ({
  status,
  sinceDay: "2026-11-02",
  bankedKcal: status === "locked" ? 200 : 320,
  missingKcal: status === "locked" ? 100 : 0,
  bonusKcal: 0,
  dayKcal: status === "locked" ? 1900 : 2020,
  maintenanceKcal: 1700,
});

const streak: ProteinStreak = { days: 5, startDay: "2026-11-04", todayReached: true, milestone: 5, brokenDays: null };

describe("topFoodsByKcal", () => {
  it("sums the entries by name and sorts them by kcal", () => {
    const entry = { grams: 50, servings: null, protein: 3, carbs: 25, fat: 17 };
    const top = topFoodsByKcal(
      [
        { ...entry, label: "Patatine", kcal: 270 },
        { ...entry, label: "Mela", kcal: 80 },
        { ...entry, label: "Patatine", kcal: 270 },
      ],
      1,
    );
    expect(top).toEqual([{ label: "Patatine", times: 2, kcal: 540, protein: 6, carbs: 50, fat: 34 }]);
  });
});

describe("coachEvents", () => {
  const base = { kind: "notification" as const, today: "2026-11-08", targetKcal: 1700, streak };

  it("reports an overshoot beyond what the recharge allows", () => {
    const events = coachEvents({ ...base, todayKcal: 1900, recharge: recharge("locked"), deliveredKeys: new Set() });
    const postponed = coachEvents({
      ...base,
      todayKcal: 2100,
      recharge: recharge("postponed"),
      deliveredKeys: new Set(["streak-milestone:2026-11-04:5", "recharge-unlocked:2026-11-02"]),
    });
    expect(postponed.map((event) => event.kind)).toEqual(["overshoot"]);
    expect(events.map((event) => event.kind)).toEqual(["overshoot", "streak_milestone"]);
    const unlocked = coachEvents({
      ...base,
      todayKcal: 1900,
      recharge: recharge("unlocked"),
      deliveredKeys: new Set(),
    });
    expect(unlocked.map((event) => event.kind)).toEqual(["streak_milestone", "recharge_unlocked"]);
  });

  it("sends one-time events only once", () => {
    const events = coachEvents({
      ...base,
      todayKcal: 1000,
      recharge: recharge("unlocked"),
      deliveredKeys: new Set(["streak-milestone:2026-11-04:5", "recharge-unlocked:2026-11-02"]),
    });
    expect(events).toEqual([]);
  });

  it("has no events for weigh-ins and reports", () => {
    expect(
      coachEvents({
        ...base,
        kind: "weigh_in",
        todayKcal: 5000,
        recharge: recharge("locked"),
        deliveredKeys: new Set(),
      }),
    ).toEqual([]);
  });
});

describe("weeklyReportStats", () => {
  it("averages the logged days of the week and judges the recharge", () => {
    const stats = weeklyReportStats({
      today: "2026-11-08",
      targetKcal: 1700,
      targetProteinG: 140,
      dailyTotals: [
        { day: "2026-11-01", kcal: 3000, protein: 200 },
        { day: "2026-11-02", kcal: 1600, protein: 150 },
        { day: "2026-11-03", kcal: 1500, protein: 120 },
        { day: "2026-11-04", kcal: 2000, protein: 145 },
        { day: "2026-11-05", kcal: 900, protein: 30 },
      ],
      incompleteDays: ["2026-11-05"],
      rechargeEvents: [
        { day: "2026-11-04", outcome: "used", bonusKcal: 300 },
        { day: "2026-11-06", outcome: "declined", bonusKcal: 0 },
      ],
    });
    expect(stats).toMatchObject({
      loggedDays: 3,
      averageKcal: 1700,
      proteinTargetDays: 2,
      rechargeDays: ["2026-11-04"],
      rechargeBonusKcal: 300,
    });
    expect(stats.averageProteinG).toBeCloseTo(138.33);
  });
});

describe("buildCoachInput", () => {
  it("translates the snapshot into the JSON of the system prompt", () => {
    const input = buildCoachInput({
      kind: "notification",
      today: "2026-11-08",
      time: "13:05",
      targets: { kcal: 1700, proteinG: 140 },
      todayTotals: { kcal: 950.4, protein: 61.6 },
      foods: [
        { meal: "lunch", label: "Patatine", grams: 50.4, servings: null, kcal: 270.2, protein: 3.1, carbs: 25, fat: 17.4 },
      ],
      moment: "dopo_pasto",
      justLoggedMeal: "lunch",
      format: "confronto_assurdo",
      variety: {
        tono: "deluso",
        lunghezza: "una_frase",
        richiamo_tormentone: false,
        contesto: { giorno_della_settimana: "domenica", weekend: true, festivita: null, fascia: "pranzo" },
        peccati_recenti: [],
      },
      weekly: weeklyBudget({ day: "2026-11-08", targetKcal: 1700, dailyKcal: [{ day: "2026-11-08", kcal: 950 }] }),
      recharge: recharge("unlocked"),
      streak,
      weight: {
        lastWeighIn: { day: "2026-11-08", kg: 80.04 },
        changeFromPrevious: { kg: 0.6, previousDay: "2026-11-07" },
        average7Kg: 80.31,
        weeklyTrendKg: -0.42,
        weeklyRateKg: -0.35,
        trend: "down",
        likelyWater: true,
        target: { kg: 75, arrivalDay: "2027-03-14", reason: "observed", shiftDays: 6 },
      },
      level: "jackpot",
      events: [{ kind: "recharge_unlocked", key: "recharge-unlocked:2026-11-02" }],
      recentMessages: ["Prima battuta."],
      rejectedMessages: ["Battuta noiosa."],
      report: null,
    });
    expect(input).toMatchObject({
      tipo: "notifica",
      momento: "dopo_pasto",
      formato: "confronto_assurdo",
      tono: "deluso",
      lunghezza: "una_frase",
      contesto: { weekend: true, fascia: "pranzo" },
      ora: "13:05",
      oggi: { kcal: 950, obiettivo_kcal: 1700, kcal_massime_oggi: 2020, proteine_g: 62, obiettivo_proteine_g: 140 },
      budget_settimanale: { giorni_rimasti: 1 },
      ricarica: {
        stato: "sbloccata",
        kcal_messe_da_parte: 320,
        kcal_massime_con_ricarica: 2020,
        kcal_mancanti_per_sbloccarla: 0,
      },
      serie: { giorni_sopra_obiettivo_proteine: 5, traguardo: 5 },
      cibi_oggi: [
        {
          pasto: "pranzo",
          nome: "Patatine",
          grammi: 50,
          porzioni: null,
          kcal: 270,
          proteine_g: 3,
          carboidrati_g: 25,
          grassi_g: 17,
        },
      ],
      pasto_appena_registrato: "pranzo",
      peso: {
        ultima_pesata: { kg: 80, giorni_fa: 0 },
        variazione_dalla_pesata_precedente_kg: 0.6,
        media_7_giorni_kg: 80.3,
        trend: "in calo",
        probabile_acqua_glicogeno_sale: true,
      },
      obiettivo_peso: {
        kg: 75,
        data_prevista: "il 14 marzo 2027",
        spostamento_giorni_dall_ultima_volta: 6,
        nota: null,
      },
      livello: "jackpot",
      eventi: ["ricarica appena sbloccata"],
      ultimi_messaggi: ["Prima battuta."],
      battute_bocciate: ["Battuta noiosa."],
    });
    expect(input).not.toHaveProperty("settimana");
    expect(input).not.toHaveProperty("pasti_non_registrati");
  });
});

describe("coachSystemPrompt", () => {
  it("fills in the name and the targets", () => {
    const prompt = coachSystemPrompt({ name: "Pietro", targetKcal: 1700, targetProteinG: 140, targetWeightKg: 75 });
    expect(prompt).toContain("Sei il coach alimentare di Pietro");
    expect(prompt).toContain("(1700 kcal, 140 g proteine)");
    expect(prompt).toContain("la data prevista di arrivo a 75 kg si è spostata");
    expect(prompt).toContain("mai oltre 140 caratteri");
    expect(prompt).not.toContain("Skyr");
    expect(prompt).not.toContain("mai il corpo");
    expect(coachSystemPrompt({ name: "Anna", targetKcal: 1800, targetProteinG: 120, targetWeightKg: null })).toContain(
      "obiettivo: peso obiettivo non impostato",
    );
  });
});

describe("storedCoachInput", () => {
  it("drops what can be rebuilt from other rows and keeps the rest", () => {
    const input = {
      tipo: "notifica",
      formato: "confronto_assurdo",
      tono: "secco",
      record: { proteine_massime: true, kcal_massime: false, serie_piu_lunga: false },
      ultimi_messaggi: ["2026-12-05 21:00: Complimenti."],
      ultimi_14_giorni: [{ giorno: "2026-12-05", kcal: 2100, proteine_g: 140 }],
    } as unknown as Parameters<typeof storedCoachInput>[0];
    expect(storedCoachInput(input)).toEqual({
      tipo: "notifica",
      formato: "confronto_assurdo",
      tono: "secco",
      record: { proteine_massime: true, kcal_massime: false, serie_piu_lunga: false },
    });
  });
});
