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
  const redundant: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path === "/api/session" || path.endsWith("/workspace")) redundant.push(path);
  });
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
  const tenant = page.locator(".field-scope select").first();
  await expect(tenant).toBeVisible();
  expect(redundant).toEqual([]);
  await tenant.selectOption({ label: "Lampung" });
  await expect(page.locator(".priority-list")).toContainText("KLB-01");
  await capture("workspace-mobile");
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const width of [1440, 1600, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const area = await page.locator(".workspace").boundingBox();
    const sidebar = await page.locator(".field-sidebar").boundingBox();
    const account = await page.locator(".field-account").boundingBox();
    expect(area!.x).toBe(0);
    expect(sidebar!.x).toBe(0);
    const right = width - area!.width;
    expect(right).toBeGreaterThanOrEqual(24);
    expect(right).toBeLessThanOrEqual(32);
    expect(account!.x + account!.width).toBeCloseTo(area!.width, 1);
  }
  await page.setViewportSize({ width: 1600, height: 900 });
  await capture("workspace");
  await page.getByRole("button", { name: id.light }).click();
  await capture("workspace-light");
  await page.getByRole("button", { name: id.dark }).click();
  await page.getByRole("button", { name: id.members }).click();
  await expect(page.locator("table")).toContainText("audit@example.test");
  await page.locator(".lang select").selectOption("en-US");
  await expect(page.getByRole("heading", { name: en.members })).toBeVisible();
  await expect(tenant.locator("option:checked")).toHaveText("Lampung");
  await page.getByRole("button", { name: en.audit }).click();
  await expect(page.locator("table")).toContainText(en.allowed);
  await tenant.selectOption({ label: "Bengkulu" });
  await expect(page.locator(".field-section").first()).toContainText(en.fieldNoHigh);
  await expect(page.getByRole("button", { name: en.members })).toHaveCount(0);
  await page.locator(".field-reference summary").click();
  for (const [locale, catalog] of [
    ["zh-CN", zh],
    ["id-ID", id],
    ["en-US", en],
  ] as const) {
    await page.locator(".lang select").selectOption(locale);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator(".lang span")).toHaveText(locale.slice(-2));
    await expect(
      page.getByRole("heading", { name: catalog.fieldOverview, exact: true }),
    ).toBeVisible();
    await expect(page.locator(".field-reference")).toContainText("Bengkulu");
    const values = page.locator(".field-reference dl").last().locator("dd");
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
  await page.getByLabel(en.fieldAccount).click();
  await page.getByRole("button", { name: en.logout }).click();
  await expect(page.getByRole("heading", { name: en.signIn })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: en.signIn })).toBeVisible();
  expect(errors).toEqual([]);
});

test("theme, flag, country code and chevron share a stable center line", async ({ page }) => {
  await page.route("**/api/google/challenge", (route) =>
    route.fulfill({ json: { enabled: false } }),
  );
  await page.goto("/");
  await expect(page.locator("#email")).toBeVisible();
  const controls = page.locator(".preferences");
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    let initial: number[] | undefined;
    for (const locale of ["id-ID", "en-US", "zh-CN"]) {
      await controls.locator("select").selectOption(locale);
      for (const theme of ["dark", "light"]) {
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        const centers = await controls
          .locator("button svg, .flag, .lang span, .lang svg:last-child")
          .evaluateAll((nodes) =>
            nodes.map((node) => {
              const box = node.getBoundingClientRect();
              return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
            }),
          );
        expect(centers).toHaveLength(4);
        const xs = centers.map((center) => center.x);
        initial ??= xs;
        expect(xs).toEqual(initial);
        for (const center of centers) expect(center.y).toBeCloseTo(centers[0].y, 1);
        await controls.locator("button").click();
      }
    }
  }
});

test("theme and flag persist on compact screens", async ({ page }) => {
  await page.route("**/api/google/challenge", (route) =>
    route.fulfill({ json: { enabled: false } }),
  );
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".lang span")).toHaveText("ID");
  await expect(page.locator(".flag")).toBeVisible();
  await page.getByRole("button", { name: id.light }).click();
  await page.locator(".lang select").selectOption("zh-CN");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".lang span")).toHaveText("CN");
  await expect(page.getByRole("button", { name: zh.dark })).toBeVisible();
  expect(await page.locator("form").evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(280);
});

test("local password recovery handles sender status, retry, errors and success", async ({
  page,
}) => {
  await page.route("**/api/google/challenge", (route) =>
    route.fulfill({ json: { enabled: false } }),
  );
  const address = "local@example.org";
  let requests = 0;
  await page.route("**/api/password/request", (route) => {
    expect(route.request().postDataJSON()).toEqual({ email: address, locale: "id-ID" });
    return route.fulfill(
      ++requests === 1
        ? { status: 503, json: { code: "mailDisabled" } }
        : { status: 202, json: { ok: true } },
    );
  });
  await page.route("**/api/password/reset", (route) => {
    const { code, email } = route.request().postDataJSON();
    expect(email).toBe(address);
    return route.fulfill(
      code === "01234567" ? { json: { ok: true } } : { status: 400, json: { code: "codeInvalid" } },
    );
  });
  await page.goto("/");
  await page.getByLabel(id.email).fill(address);
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click(id.forgot);
  await click(id.sendCode);
  const alert = page.locator("form").getByRole("alert");
  await expect(alert).toHaveText(id.mailDisabled);
  await click(id.sendCode);
  const otp = page.getByLabel(id.otp, { exact: true });
  await otp.fill("99999999");
  await click(id.resend);
  // A successful resend replaces the input. Wait for the previous code to clear.
  await expect(otp).toHaveValue("");
  await otp.fill("11111111");
  await page.locator("#password").fill("synthetic-only-1");
  await page.locator("#confirm").fill("synthetic-only-2");
  await click(id.savePassword);
  await expect(alert).toHaveText(id.passwordMismatch);
  await page.locator("#confirm").fill("synthetic-only-1");
  await click(id.savePassword);
  await expect(alert).toHaveText(id.codeInvalid);
  await otp.fill("01234567");
  await click(id.savePassword);
  await expect(page.getByText(id.resetDone)).toBeVisible();
  await expect(page.locator("#password")).toHaveValue("");
  expect(requests).toBe(3);
});

test("offline login shows a single error and can retry Google setup", async ({ page }) => {
  let unavailable = true;
  await page.context().addCookies([
    { name: "plantiq_local", value: "fixture", url: "http://127.0.0.1:3100", httpOnly: true },
  ]);
  await page.route("**/api/session", (route) =>
    route.fulfill(
      unavailable
        ? { status: 503, json: { code: "offline" } }
        : { status: 401, json: { code: "session" } },
    ),
  );
  await page.route("**/api/google/challenge", (route) =>
    route.fulfill({ json: { enabled: false } }),
  );
  await page.goto("/");
  await expect(page.locator("form").getByRole("alert")).toHaveText(id.offline + id.retry);
  await expect(page.locator(".google-choice")).toHaveCount(0);
  unavailable = false;
  await page.getByRole("button", { name: id.retry }).click();
  await expect(page.getByText(id.googleSetup)).toBeVisible();
  for (const width of [320, 390, 768, 1024, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator("#email")).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});
