import { expect, test } from "@playwright/test";
import id from "../../../locales/id-ID.json";

test("candidate profiles use scoped data and remain usable at phone widths", async ({ page }) => {
  const password = process.env.DEMO_PASSWORD;
  if (!password) throw new Error("Set DEMO_PASSWORD for the isolated demo");
  await page.goto("/");
  await page.getByLabel(id.email).fill("admin@example.test");
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: id.login, exact: true }).click();
  const tenant = page.locator(".field-scope select").first();
  await tenant.selectOption({ label: "Lampung" });
  await page.getByRole("button", { name: id.sites, exact: true }).click();
  const profile = page.locator(".sites-profile");
  await expect(profile.locator("h2")).toHaveText("SIM-18-01");
  await expect(profile).toContainText("SIM-A");
  await expect(profile).toContainText("SIM-B");
  await expect(profile).toContainText(id.siteGIS);
  const capture = async (name: string) => {
    if (process.env.SCREEN_DIR)
      await page.screenshot({ path: process.env.SCREEN_DIR + "/" + name + ".png", fullPage: true });
  };
  await capture("sites-desktop");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: id.siteExport }).click();
  expect((await download).suggestedFilename()).toBe("SIM-18-01.zip");
  await page
    .locator(".sites-list")
    .getByRole("button", { name: /SIM-18-02/ })
    .click();
  await expect(profile.locator("h2")).toHaveText("SIM-18-02");
  await expect(profile).toContainText("6,1");
  await page.getByRole("button", { name: id.siteAdd }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: id.siteNew, exact: true }).click();
  const code = page.getByLabel(id.siteCode);
  await code.fill("SIM-123");
  expect(await code.evaluate((el) => (el as HTMLInputElement).checkValidity())).toBe(true);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".sites-mobile").selectOption({ index: 0 });
  await expect(profile.locator("h2")).toHaveText("SIM-18-01");
  await capture("sites-mobile");
  for (const width of [320, 390, 768, 1025, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const lang of ["en-US", "zh-CN", "id-ID"]) {
      await page.locator(".lang select").selectOption(lang);
      await expect(profile.locator("h2")).toBeVisible();
      expect(
        await profile.evaluate((el) => {
          const actions = el.querySelector(".sites-actions")!.getBoundingClientRect();
          const content = el.querySelector(".sites-warning, .sites-table")!.getBoundingClientRect();
          return actions.bottom <= content.top;
        }),
      ).toBe(true);
      expect(
        await page.evaluate(() =>
          [
            ...document.querySelectorAll(".sites-profile,.sites-layout,.sites-row,.sites-index"),
          ].every((el) => el.scrollWidth <= el.clientWidth + 1),
        ),
      ).toBe(true);
    }
  }
  await page.locator(".field-scope select").last().selectOption("11");
  await expect(page.getByText(id.fieldNoProvince)).toBeVisible();
  await expect(profile).toHaveCount(0);
  await tenant.selectOption({ label: "Bengkulu" });
  await page.getByRole("button", { name: id.sites, exact: true }).click();
  await expect(profile.locator("h2")).toHaveText("SIM-17-01");
  await expect(page.locator(".sites-index")).not.toContainText("SIM-18");
  await profile.getByRole("button", { name: id.weatherData, exact: true }).click();
  await expect(page.locator(".wx-data")).toContainText("Bengkulu");
});
