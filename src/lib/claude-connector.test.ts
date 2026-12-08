import { describe, expect, it } from "vitest";
import {
  describeContainer,
  describeDay,
  describeFoodCandidate,
  describeFoodDetail,
  describeMeasurement,
  describeProfile,
  describeRecipeDetail,
  describeProgress,
  describeRecipeCandidate,
  describeSavedMeal,
  describeStoredMeal,
  describeWeightTrend,
  subtractContainerWeight,
} from "./claude-connector";

describe("describeContainer", () => {
  it("exposes the containerId and rounds the empty weight", () => {
    expect(describeContainer({ id: "cookware-1", name: "Pentola colossale", weightG: 1250.04 })).toEqual({
      containerId: "cookware-1",
      name: "Pentola colossale",
      weightG: 1250,
    });
  });
});

describe("subtractContainerWeight", () => {
  const container = { id: "cookware-1", name: "Pentola colossale", weightG: 1250 };

  it("returns the net weight rounded to whole grams", () => {
    expect(subtractContainerWeight(container, 2140)).toBe(890);
    expect(subtractContainerWeight(container, 2140.6)).toBe(891);
  });

  it("refuses a gross weight that does not exceed the container", () => {
    expect(() => subtractContainerWeight(container, 1250)).toThrow(
      "The weight read with the container (1250 g) does not exceed the empty weight of «Pentola colossale» (1250 g).",
    );
    expect(() => subtractContainerWeight(container, 900)).toThrow(/does not exceed/);
  });
});

describe("describeFoodCandidate", () => {
  it("joins name and brand and rounds the values", () => {
    expect(
      describeFoodCandidate({
        id: "food-1",
        name: "Yogurt greco",
        brand: "Fage",
        unit: "g",
        per100: { kcal: 96.6, protein: 9.04, carbs: 3.96, fat: 5.01 },
        portions: [{ label: "1 vasetto", grams: 170 }],
        lastGrams: 170,
        isFavorite: true,
        isOwn: false,
      }),
    ).toEqual({
      foodId: "food-1",
      name: "Yogurt greco, Fage",
      unit: "g",
      per100: { kcal: 97, protein: 9, carbs: 4, fat: 5 },
      portions: [{ label: "1 vasetto", grams: 170 }],
      lastGrams: 170,
      favorite: true,
      own: false,
    });
  });
});

describe("describeRecipeCandidate", () => {
  it("exposes the cooked weight and the values per serving", () => {
    expect(
      describeRecipeCandidate({
        id: "recipe-1",
        name: "Lasagne",
        per100: { kcal: 180, protein: 9, carbs: 15, fat: 9 },
        perServing: { kcal: 450.4, protein: 22.5, carbs: 37.5, fat: 22.5 },
        servings: 4,
        finalWeightG: 1000.4,
        servingWeightG: 250.1,
        hasCookedWeight: true,
        hasServingWeight: false,
      }),
    ).toMatchObject({
      recipeId: "recipe-1",
      servings: 4,
      servingGrams: null,
      cookedWeightG: 1000,
      rawWeightG: null,
      perServing: { kcal: 450 },
    });
  });

  it("reports the raw weight when the cooked weight is unknown", () => {
    expect(
      describeRecipeCandidate({
        id: "recipe-2",
        name: "Pasta al pomodoro",
        per100: { kcal: 300, protein: 10, carbs: 60, fat: 3 },
        perServing: { kcal: 300, protein: 10, carbs: 60, fat: 3 },
        servings: 1,
        finalWeightG: 100,
        servingWeightG: 100,
        hasCookedWeight: false,
        hasServingWeight: false,
      }),
    ).toMatchObject({ cookedWeightG: null, rawWeightG: 100 });
  });

  it("exposes a fixed serving weight with the derived servings count", () => {
    expect(
      describeRecipeCandidate({
        id: "recipe-3",
        name: "Torta di mele",
        per100: { kcal: 250, protein: 4, carbs: 35, fat: 10 },
        perServing: { kcal: 250, protein: 4, carbs: 35, fat: 10 },
        servings: 1100 / 100,
        finalWeightG: 1100,
        servingWeightG: 100,
        hasCookedWeight: true,
        hasServingWeight: true,
      }),
    ).toMatchObject({ servings: 11, servingGrams: 100, cookedWeightG: 1100 });
  });
});

describe("describeDay", () => {
  const diary = {
    meals: [
      {
        meal: "breakfast" as const,
        entries: [
          {
            id: "entry-1",
            meal: "breakfast" as const,
            kind: "food" as const,
            foodId: "food-1",
            recipeId: null,
            label: "Latte",
            grams: 200,
            servings: null,
            portionLabel: null,
            nutrients: { kcal: 128, protein: 6.6, carbs: 9.6, fat: 7.2 },
          },
        ],
        totals: { kcal: 128, protein: 6.6, carbs: 9.6, fat: 7.2 },
      },
      { meal: "lunch" as const, entries: [], totals: { kcal: 0, protein: 0, carbs: 0, fat: 0 } },
    ],
    totals: { kcal: 128, protein: 6.6, carbs: 9.6, fat: 7.2 },
  };

  it("labels meals in Italian and computes the kcal left", () => {
    const summary = describeDay("2026-10-16", diary, { kcal: 2000, proteinG: 120, carbsG: 220, fatG: 70 });
    expect(summary.meals[0]).toMatchObject({ label: "Colazione", entries: [{ entryId: "entry-1", kcal: 128 }] });
    expect(summary.meals[0].entries[0]).toMatchObject({ type: "food", foodId: "food-1" });
    expect(summary.meals[0].entries[0]).not.toHaveProperty("recipeId");
    expect(summary.remainingKcal).toBe(1872);
    expect(summary.targets).toEqual({ kcal: 2000, protein: 120, carbs: 220, fat: 70 });
  });

  it("leaves the remaining kcal empty without a goal", () => {
    expect(describeDay("2026-10-16", diary, null).remainingKcal).toBeNull();
  });
});

describe("describeSavedMeal", () => {
  it("lists the items and rounds the totals", () => {
    expect(
      describeSavedMeal({
        id: "saved-1",
        name: "Colazione solita",
        defaultMeal: "breakfast",
        items: [
          { id: "item-1", name: "Latte", grams: 200.04, servings: null },
          { id: "item-2", name: "Torta di mele", grams: null, servings: 1 },
        ],
        totals: { kcal: 420.6, protein: 12.04, carbs: 60, fat: 14.26 },
      }),
    ).toEqual({
      savedMealId: "saved-1",
      name: "Colazione solita",
      meal: "breakfast",
      items: [
        { itemId: "item-1", name: "Latte", grams: 200, servings: null },
        { itemId: "item-2", name: "Torta di mele", grams: null, servings: 1 },
      ],
      kcal: 421,
      protein: 12,
      carbs: 60,
      fat: 14.3,
    });
  });
});

describe("describeStoredMeal", () => {
  it("adds the storage age and flags meals to check", () => {
    expect(
      describeStoredMeal(
        {
          id: "stored-1",
          name: "Lasagna",
          location: "fridge",
          preparedOn: "2026-10-17",
          portions: 2,
          items: [{ id: "item-1", label: "Lasagna", grams: 350.04, servings: null }],
          perPortion: { kcal: 560.4, protein: 30.04, carbs: 50, fat: 25.26 },
        },
        "2026-10-22",
      ),
    ).toEqual({
      storedMealId: "stored-1",
      name: "Lasagna",
      location: "fridge",
      preparedOn: "2026-10-17",
      daysStored: 5,
      checkBeforeEating: true,
      portionsLeft: 2,
      portionItems: [{ itemId: "item-1", name: "Lasagna", grams: 350, servings: null }],
      perPortion: { kcal: 560, protein: 30, carbs: 50, fat: 25.3 },
    });
  });
});

describe("describeFoodDetail", () => {
  it("keeps one decimal and the optional values for editing", () => {
    expect(
      describeFoodDetail({
        id: "food-1",
        name: "Yogurt greco",
        brand: null,
        barcode: "8001234567890",
        source: "user",
        unit: "g",
        kcal: 96.64,
        protein: 9.04,
        carbs: 3.96,
        fat: 5.01,
        sugars: 3.96,
        saturatedFat: null,
        fiber: 0,
        salt: 0.12,
        portions: [{ label: "1 vasetto", grams: 170 }],
        isFavorite: false,
        isOwn: true,
      }),
    ).toEqual({
      foodId: "food-1",
      name: "Yogurt greco",
      brand: null,
      barcode: "8001234567890",
      source: "user",
      unit: "g",
      per100: { kcal: 96.6, protein: 9, carbs: 4, sugars: 4, fat: 5, saturatedFat: null, fiber: 0, salt: 0.1 },
      portions: [{ label: "1 vasetto", grams: 170 }],
      favorite: false,
      own: true,
    });
  });
});

describe("describeRecipeDetail", () => {
  it("lists the ingredients with their kcal", () => {
    const detail = describeRecipeDetail(
      {
        id: "recipe-1",
        name: "Porridge",
        per100: { kcal: 80, protein: 4, carbs: 11, fat: 2 },
        perServing: { kcal: 240, protein: 12, carbs: 33, fat: 6 },
        servings: 2,
        finalWeightG: 600,
        servingWeightG: 300,
        hasCookedWeight: true,
        hasServingWeight: false,
      },
      {
        notes: null,
        isFavorite: true,
        ingredients: [
          { id: "ingredient-1", foodId: "food-1", subRecipeId: null, name: "Fiocchi d'avena", unit: "g", grams: 80, per100: { kcal: 372, protein: 13.5, carbs: 58.7, fat: 7 } },
          { id: "ingredient-2", foodId: null, subRecipeId: "recipe-9", name: "Composta di mele", unit: "g", grams: 50, per100: { kcal: 60, protein: 0, carbs: 15, fat: 0 } },
        ],
      },
    );
    expect(detail).toMatchObject({ recipeId: "recipe-1", cookedWeightG: 600, notes: null, favorite: true });
    expect(detail.ingredients).toEqual([
      { foodId: "food-1", name: "Fiocchi d'avena", unit: "g", grams: 80, kcal: 298 },
      { ingredientId: "ingredient-2", recipeId: "recipe-9", name: "Composta di mele", unit: "g", grams: 50, kcal: 30 },
    ]);
  });
});

describe("describeMeasurement", () => {
  it("leaves out the empty values", () => {
    expect(
      describeMeasurement({
        id: "measurement-1",
        measuredOn: "2026-10-20",
        weightKg: 81.5,
        bodyFatPercent: 22,
        musclePercent: null,
        visceralFat: null,
        bodyWaterPercent: null,
        boneMassKg: null,
        waistCm: 90,
        hipCm: null,
        note: null,
      }),
    ).toEqual({ measurementId: "measurement-1", day: "2026-10-20", weightKg: 81.5, bodyFatPercent: 22, waistCm: 90 });
  });
});

describe("describeProfile", () => {
  it("reports a missing profile as incomplete", () => {
    expect(describeProfile(null, null)).toMatchObject({ complete: false, goal: null, targets: null });
  });

  it("hides the weekly rate when the goal is to maintain", () => {
    const summary = describeProfile(
      {
        sex: "female",
        birthDate: "1990-05-01",
        heightCm: 168,
        activityLevel: "light",
        goal: "maintain",
        weeklyRateKg: 0.5,
        targetWeightKg: null,
        targetKcal: 1900,
        targetProteinG: 110,
        targetCarbsG: 220,
        targetFatG: 65,
        targetsCustomized: false,
      },
      { weightKg: 62.04, measuredOn: "2026-10-20" },
    );
    expect(summary).toMatchObject({
      complete: true,
      weeklyRateKg: null,
      latestWeight: { day: "2026-10-20", kg: 62 },
      targets: { kcal: 1900, protein: 110, carbs: 220, fat: 65, custom: false },
    });
  });
});

describe("describeWeightTrend", () => {
  it("returns nothing without weigh-ins", () => {
    expect(describeWeightTrend([], "2026-10-08")).toBeNull();
  });

  it("keeps the last weigh-in of each day and measures the change", () => {
    const trend = describeWeightTrend([
      { day: "2026-09-01", value: 84 },
      { day: "2026-10-01", value: 82.4 },
      { day: "2026-10-08", value: 82 },
      { day: "2026-10-08", value: 81.6 },
    ], "2026-10-08");
    expect(trend).toEqual({
      latest: { day: "2026-10-08", kg: 81.6 },
      sevenDayAverageKg: 81.6,
      change7Days: { kg: -0.8, sinceDay: "2026-10-01" },
      change30Days: { kg: -2.4, sinceDay: "2026-09-01" },
      weeklyChangeKg: null,
    });
  });

  it("reports the weekly rate of the last four weeks counted from today", () => {
    const weights = [
      { day: "2026-10-01", value: 82 },
      { day: "2026-10-08", value: 81.6 },
      { day: "2026-10-15", value: 81.2 },
    ];
    expect(describeWeightTrend(weights, "2026-10-15")?.weeklyChangeKg).toBe(-0.4);
    expect(describeWeightTrend(weights, "2026-11-20")?.weeklyChangeKg).toBeNull();
  });
});

describe("describeProgress", () => {
  const today = "2026-10-21";
  const base = {
    today,
    days: 7,
    targets: { kcal: 2000, proteinG: 120, carbsG: 220, fatG: 70 },
    weights: [],
    incompleteDays: [],
    maintenance: { status: "insufficient" as const, loggedDays: 3, weightSpanDays: 0, excludedIncompleteDays: 0 },
    suggestedTargetKcal: null,
  };
  const totals = (day: string, kcal: number) => ({ day, kcal, protein: 100, carbs: 200, fat: 60 });

  it("averages the complete days before today", () => {
    const progress = describeProgress({
      ...base,
      dailyTotals: [
        totals("2026-10-10", 3000),
        totals("2026-10-19", 1800),
        totals("2026-10-20", 2200),
        totals("2026-10-18", 400),
        totals(today, 900),
      ],
    });
    expect(progress.fromDay).toBe("2026-10-15");
    expect(progress.days.map((day) => day.day)).toEqual(["2026-10-19", "2026-10-20", "2026-10-18", today]);
    expect(progress.average).toEqual({ kcal: 2000, protein: 100, carbs: 200, fat: 60, overDays: 2 });
  });

  it("computes this week's budget from Monday", () => {
    const progress = describeProgress({
      ...base,
      dailyTotals: [totals("2026-10-19", 2500), totals(today, 500)],
    });
    expect(progress.week).toMatchObject({
      weekStart: "2026-10-19",
      budgetKcal: 14_000,
      eatenKcal: 5000,
      daysLeft: 5,
    });
  });

  it("leaves the days marked as incomplete out of the average and the weekly budget", () => {
    const progress = describeProgress({
      ...base,
      incompleteDays: ["2026-10-19"],
      dailyTotals: [totals("2026-10-19", 900), totals("2026-10-20", 2200), totals(today, 500)],
    });
    expect(progress.days.find((day) => day.day === "2026-10-19")?.incomplete).toBe(true);
    expect(progress.days.find((day) => day.day === "2026-10-20")?.incomplete).toBe(false);
    expect(progress.average).toMatchObject({ kcal: 2200, overDays: 1 });
    expect(progress.week).toMatchObject({ eatenKcal: 4700, remainingKcal: 9300 });
  });

  it("explains what the maintenance estimate still needs", () => {
    const progress = describeProgress({ ...base, targets: null, dailyTotals: [] });
    expect(progress.week).toBeNull();
    expect(progress.average).toBeNull();
    expect(progress.maintenance).toMatchObject({ status: "insufficient", loggedDays: 3 });
  });
});
