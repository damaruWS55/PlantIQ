import { expect, test } from "@playwright/test";
import id from "../../../locales/id-ID.json";

test("weather selection, run details, mobile layout and scoped download", async ({ page }) => {
  const permissions = ["workspace", "weatherSummary", "weatherData", "weatherExport"];
  await page.context().addCookies([
    { name: "plantiq_local", value: "fixture", url: "http://127.0.0.1:3100", httpOnly: true },
  ]);
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        email: "qa@example.test",
        csrf: "fixture",
        tenants: [{ id: "demo", name: "Lampung", role: "admin", permissions }],
      },
    }),
  );
  await page.route("**/api/tenants/demo/workspace", (r) =>
    r.fulfill({ json: { name: "Lampung", latitude: -5.43, longitude: 105.25 } }),
  );
  const days = Array.from({ length: 366 }, (_, i) => ({
    date: new Date(Date.UTC(2024, 0, i + 1)).toISOString().slice(0, 10),
    rain: i === 365 ? null : i % 12,
    temp: 23 + (i % 5),
  }));
  const sample = {
    start: "2024-01-01",
    through: "2024-12-31",
    version: "v1",
    origin: "reanalysis",
    days,
    latest: days[364],
    fetched: "2025-01-01T01:00:00Z",
    runs: {
      morning: {
        at: "2025-01-01T00:00:00Z",
        stage: "complete",
        attempts: ["network", "success"],
        ok: true,
        accepted: 731,
        missing: 1,
        durations: { fetch: 400, validate: 12, publish: 45 },
      },
    },
  };
  await page.route("**/api/tenants/demo/weather*?*", (r) => {
    const url = new URL(r.request().url());
    if (url.pathname.endsWith("Export"))
      return r.fulfill({ status: 409, json: { code: "weatherUpdated" } });
    return r.fulfill({
      json: url.searchParams.get("province") === "18" ? sample : { ...sample, origin: "synthetic" },
    });
  });
  await page.goto("/");
  await expect(page.locator(".wx-card")).toContainText(id.wxNasa);
  await page.getByRole("button", { name: id.wxHistory }).click();
  const graph = page.getByRole("slider");
  await expect(graph).toHaveCount(2);
  await graph.first().press("End");
  await expect(graph.last()).toHaveValue("29");
  await expect(page.locator(".wx-readout")).toContainText(id.wxMissing);
  await page.getByLabel(id.wxRange).selectOption("12m");
  await expect(graph.first()).toHaveAttribute("max", "365");
  await page.getByRole("button", { name: new RegExp(id.wxmorning) }).click();
  await expect(page.getByRole("dialog")).toContainText(id.wxNetwork);
  await page.keyboard.press("Escape");
  await page.getByLabel(id.wxRange).selectOption("custom");
  await page.getByLabel(id.fieldFrom).fill("2024-12-10");
  await page.getByLabel(id.fieldTo).fill("2024-12-12");
  const request = page.waitForRequest("**/weatherExport?*");
  await page.getByRole("button", { name: id.weatherExport }).click();
  expect((await request).url()).toContain("province=18&start=2024-12-10&end=2024-12-12&version=v1");
  await expect(page.getByRole("alert").filter({ hasText: id.weatherUpdated })).toBeVisible();
  await page.getByRole("combobox", { name: id.fieldProvince, exact: true }).selectOption("14");
  await expect(page.locator(".wx-data")).toContainText(id.wxSim);
  await page.getByLabel(id.wxRange).selectOption("custom");
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const lang of ["id-ID", "zh-CN", "en-US"]) {
      await page.locator(".lang select").selectOption(lang);
      for (let i = 0; i < 2; i++) {
        await page.locator(".preferences button").click();
        await expect(graph.last()).toBeVisible();
        const fits = await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll(".wx-data, .wx-toolbar,.wx-readout")].every(
              (el) => el.scrollWidth <= el.clientWidth + 1,
            ),
        );
        expect(fits, lang + width).toBeTruthy();
      }
    }
  }
});
