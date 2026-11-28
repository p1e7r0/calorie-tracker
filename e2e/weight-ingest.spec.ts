import { expect, type APIRequestContext, type Page, test } from "@playwright/test";
import { registerUser } from "./helpers";

const endpoint = "/api/weights/ingest";
const source = "ha-xiaomi-scale";

async function createToken(page: Page) {
  await registerUser(page);
  await page.getByRole("tab", { name: "Impostazioni" }).click();
  const section = page.getByRole("region", { name: "Home Assistant" });
  await section.getByRole("button", { name: "Crea token" }).click();
  const token = await section.locator("code", { hasText: /^blc_/ }).innerText();
  return { section, token };
}

function ingest(request: APIRequestContext, token: string, data: Record<string, unknown>) {
  return request.post(endpoint, { headers: { authorization: `Bearer ${token}` }, data });
}

test("rejects weigh-ins without a valid token", async ({ request }) => {
  const data = { weightKg: 80, measuredAt: "2026-01-10T06:30:00Z", source };
  const attempts = [
    request.post(endpoint, { data }),
    request.post(endpoint, { headers: { authorization: `Bearer blc_${"a".repeat(43)}` }, data }),
    request.post(endpoint, { headers: { authorization: "Bearer not-a-token" }, data }),
  ];
  for (const response of await Promise.all(attempts)) {
    expect(response.status()).toBe(401);
    expect(await response.json()).toMatchObject({ error: "Non autenticato" });
  }
});

test("records the weigh-ins sent by Home Assistant", async ({ page, request }) => {
  const { section, token } = await createToken(page);

  const outOfRange = await ingest(request, token, { weightKg: 12, measuredAt: "2026-01-10T06:30:00Z", source });
  expect(outOfRange.status()).toBe(400);
  expect(await outOfRange.json()).toMatchObject({ message: "Il peso deve essere tra 25 e 400 kg." });

  const badDate = await ingest(request, token, { weightKg: 80, measuredAt: "stamattina", source });
  expect(badDate.status()).toBe(400);

  const first = await ingest(request, token, { weightKg: 80.05, measuredAt: "2026-01-10T06:30:00Z", source });
  expect(first.status()).toBe(200);
  const firstBody = await first.json();
  expect(firstBody).toMatchObject({ logged: true, skipped: null, day: "2026-01-10", weightKg: 80.05 });
  expect(firstBody.trend.latest).toEqual({ day: "2026-01-10", kg: 80.1 });

  const repeated = await ingest(request, token, { weightKg: 80.05, measuredAt: "2026-01-10T06:30:00Z", source });
  expect(await repeated.json()).toMatchObject({
    logged: false,
    skipped: "same_instant",
    measurementId: firstBody.measurementId,
  });

  const laterSameDay = await ingest(request, token, { weightKg: 81.2, measuredAt: "2026-01-10T19:00:00Z", source });
  expect(await laterSameDay.json()).toMatchObject({
    logged: false,
    skipped: "already_weighed",
    measurementId: firstBody.measurementId,
  });

  const afterMidnight = await ingest(request, token, { weightKg: 81.2, measuredAt: "2026-01-10T23:30:00Z", source });
  expect(await afterMidnight.json()).toMatchObject({ logged: true, day: "2026-01-11" });

  await page.goto("/progress");
  await page.getByRole("tab", { name: "Corpo" }).click();
  await expect(page.getByText("81,2").first()).toBeVisible();

  const asSiri = await request.post("/api/shortcuts/meal", {
    headers: { authorization: `Bearer ${token}` },
    data: { text: "una mela" },
  });
  expect(asSiri.status()).toBe(401);

  await page.goto("/profile");
  await page.getByRole("tab", { name: "Impostazioni" }).click();
  await section.getByRole("button", { name: "Revoca" }).click();
  await expect(page.getByText("Token revocato")).toBeVisible();
  const revoked = await ingest(request, token, { weightKg: 80, measuredAt: "2026-01-12T06:30:00Z", source });
  expect(revoked.status()).toBe(401);
});
