import { expect, type Page, test } from "@playwright/test";
import { registerUser } from "./helpers";

async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (value ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

async function openToday(page: Page) {
  await registerUser(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const loads = { count: 0 };
  page.on("load", () => (loads.count += 1));
  const refreshRequests = { count: 0 };
  page.on("request", (request) => {
    if (request.headers()["rsc"] === "1" && !request.headers()["next-router-prefetch"]) refreshRequests.count += 1;
  });
  return { loads, refreshRequests };
}

test("coming back to the app after a while refreshes the screen without reloading it", async ({ page }) => {
  test.setTimeout(60_000);
  const { loads, refreshRequests } = await openToday(page);

  await setHidden(page, true);
  await page.waitForTimeout(3200);
  expect(refreshRequests.count).toBe(0);
  await setHidden(page, false);

  await expect.poll(() => refreshRequests.count).toBe(1);
  expect(loads.count).toBe(0);
  await expect(page.getByRole("link", { name: "Aggiungi a colazione" })).toBeVisible();
});

test("a quick switch away and back does not refresh", async ({ page }) => {
  test.setTimeout(60_000);
  const { refreshRequests } = await openToday(page);

  await setHidden(page, true);
  await page.waitForTimeout(300);
  await setHidden(page, false);

  await page.waitForTimeout(1000);
  expect(refreshRequests.count).toBe(0);
});

test("a screen left behind while the app was away refreshes when you go back to it", async ({ page }) => {
  test.setTimeout(60_000);
  const { refreshRequests } = await openToday(page);

  await page.getByRole("link", { name: "Aggiungi a colazione" }).click();
  await expect(page).toHaveURL(/\/add/);
  await page.waitForLoadState("networkidle");
  await setHidden(page, true);
  await page.waitForTimeout(3200);
  const beforeReturn = refreshRequests.count;
  await setHidden(page, false);
  await expect.poll(() => refreshRequests.count).toBe(beforeReturn + 1);
  await page.waitForLoadState("networkidle");

  const beforeBack = refreshRequests.count;
  await page.goBack();
  await expect(page).toHaveURL(/\/(\?.*)?$/);
  await expect.poll(() => refreshRequests.count).toBeGreaterThan(beforeBack);
});
