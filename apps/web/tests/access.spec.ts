import { expect, test } from "@playwright/test";
import id from "../../../locales/id-ID.json";
import en from "../../../locales/en-US.json";
import zh from "../../../locales/zh-CN.json";

test("catalog keys and nonempty labels match", () => {
  for (const catalog of [id, en, zh]) {
    expect(Object.keys(catalog).sort()).toEqual(Object.keys(id).sort());
    expect(Object.values(catalog).every((value) => value.trim())).toBeTruthy();
  }
});

test("centered desktop login, full-height landscape and Google setup", async ({ page }) => {
  await page.route("**/api/google/challenge", (route) =>
    route.fulfill({ json: { enabled: false } }),
  );
  await page.goto("/");
  await expect(page.getByText(id.googleSetup)).toBeVisible();
  for (const [width, height] of [
    [1897, 943],
    [1440, 900],
    [1366, 768],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width, height });
    const boxes = await page.evaluate(() => {
      const bounds = (selector: string) =>
        document.querySelector(selector)!.getBoundingClientRect();
      const panel = bounds(".login-panel"),
        form = bounds("form"),
        art = bounds(".art"),
        svg = bounds(".landscape");
      return {
        horizontal: form.x + form.width / 2 - panel.x - panel.width / 2,
        vertical: form.y + form.height / 2 - panel.y - panel.height / 2,
        full: svg.height === art.height && svg.width === art.width && svg.top === art.top,
        clear: bounds(".art h2").bottom < art.height * 0.33,
        centered: getComputedStyle(document.querySelector("h1")!).textAlign,
      };
    });
    expect(Math.abs(boxes.horizontal)).toBeLessThan(1);
    expect(Math.abs(boxes.vertical)).toBeLessThan(1);
    expect(boxes.full && boxes.clear).toBeTruthy();
    expect(boxes.centered).toBe("center");
    await expect(page.locator(".region")).toHaveText("Indonesia");
    if (process.env.SCREEN_DIR && width === 1897)
      await page.screenshot({ path: process.env.SCREEN_DIR + "/desktop.png" });
  }
  await page.getByText(id.googleSetup).click();
  await expect(page.locator(".google-choice")).toContainText("127.0.0.1:3100");
  await expect(page.locator(".google-choice")).toContainText("local.ps1 google");
});

test("Google button posts the credential and offers retry on rejection", async ({ page }) => {
  await page.route("**/api/google/challenge", (route) =>
    route.fulfill({
      json: {
        enabled: true,
        clientId: "1234-example.apps.googleusercontent.com",
        nonce: "fixture",
      },
    }),
  );
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `
      window.google={accounts:{id:{
        initialize(config){this.config=config},
        renderButton(host){
          const button=document.createElement("button");
          button.type="button";
          button.textContent=this.config.nonce;
          button.onclick=()=>this.config.callback({credential:"test-credential"});
          host.appendChild(button);
        }
      }}};
    `,
    }),
  );
  await page.route("**/api/google/login", (route) => {
    expect(route.request().postDataJSON()).toEqual({ credential: "test-credential" });
    return route.fulfill({ status: 401, json: { code: "googleInvalid" } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "fixture" }).click();
  await expect(page.locator("form .error")).toHaveText(id.googleInvalid);
  await expect(page.getByRole("button", { name: "fixture" })).toBeVisible();
});

test("localized login, tenant permissions, audit, refresh and sign out", async ({ page }) => {
  const password = process.env.DEMO_PASSWORD;
  if (!password) throw new Error("Set DEMO_PASSWORD for the isolated demo");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: id.signIn })).toBeVisible();
  const capture = async (name: string) => {
    if (process.env.SCREEN_DIR)
      await page.screenshot({ path: process.env.SCREEN_DIR + "/" + name + ".png" });
  };
  await capture("login");
  await page.setViewportSize({ width: 390, height: 844 });
  await capture("mobile");
  await expect.poll(() => page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByLabel(id.email).fill("admin@example.test");
  await page.locator("#password").fill("invalid");
  await page.getByRole("button", { name: id.login, exact: true }).click();
  await expect(page.locator("form").getByRole("alert")).toHaveText(id.credentials);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: id.login, exact: true }).click();
  const tenant = page.locator(".identity select");
  await tenant.selectOption({ label: "Lampung" });
  await expect(page.locator("article").first()).toContainText("Lampung");
  await capture("workspace-mobile");
  await page.setViewportSize({ width: 1440, height: 900 });
  await capture("workspace");
  await page.getByRole("button", { name: id.members }).click();
  await expect(page.locator("table")).toContainText("audit@example.test");
  await page.locator(".lang select").selectOption("en-US");
  await expect(page.getByRole("heading", { name: en.members })).toBeVisible();
  await expect(tenant.locator("option:checked")).toHaveText("Lampung");
  await page.getByRole("button", { name: en.audit }).click();
  await expect(page.locator("table")).toContainText(en.allowed);
  await tenant.selectOption({ label: "Bengkulu" });
  await expect(page.locator("article").first()).toContainText("Bengkulu");
  await expect(page.getByRole("button", { name: en.members })).toHaveCount(0);
  await page.locator("summary").click();
  for (const [locale, catalog] of [
    ["zh-CN", zh],
    ["id-ID", id],
    ["en-US", en],
  ] as const) {
    await page.locator(".lang select").selectOption(locale);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { name: catalog.workspace })).toBeVisible();
    await expect(page.locator("article").first()).toContainText("Bengkulu");
    const values = page.locator("details dd");
    const expected = await page.evaluate(
      (locale) => [
        new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(
          new Date("2026-12-27T00:00Z"),
        ),
        new Intl.NumberFormat(locale).format(1234.56),
        new Intl.NumberFormat(locale, { style: "currency", currency: "IDR" }).format(123456),
      ],
      locale,
    );
    await expect(values).toHaveText(expected);
  }
  await page.reload();
  await page.getByRole("button", { name: en.logout }).click();
  await expect(page.getByRole("heading", { name: en.signIn })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: en.signIn })).toBeVisible();
  expect(errors).toEqual([]);
});
