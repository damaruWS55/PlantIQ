import { expect, test, type Page } from "@playwright/test";
import id from "../../../locales/id-ID.json";
import en from "../../../locales/en-US.json";
import zh from "../../../locales/zh-CN.json";

test.use({ actionTimeout: 8000 });

const lampung = {
  id: "lampung",
  name: "Lampung",
  role: "admin",
  permissions: ["workspace", "members", "audit"],
};
const bengkulu = { id: "bengkulu", name: "Bengkulu", role: "analyst", permissions: ["workspace"] };

async function session(page: Page, tenants = [lampung, bengkulu]) {
  await page.context().addCookies([
    { name: "plantiq_local", value: "fixture", url: "http://127.0.0.1:3100", httpOnly: true },
  ]);
  await page.route("**/api/session", (route) =>
    route.fulfill({ json: { email: "demo@example.test", csrf: "test", tenants } }),
  );
  await page.route("**/api/tenants/*/workspace", (route) =>
    route.fulfill({
      json: {
        name: route.request().url().includes("bengkulu") ? "Bengkulu" : "Lampung",
        latitude: -5.43,
        longitude: 105.25,
      },
    }),
  );
}

test("phone overview shares two control axes and equal outer margins", async ({ page }) => {
  await session(page);
  await page.goto("/");
  await expect(page.locator(".priority-list")).toBeVisible();
  for (const width of [320, 360, 390, 412, 430]) {
    await page.setViewportSize({ width, height: 844 });
    const positions = await page.evaluate(() => {
      const rect = (q: string) => document.querySelector(q)!.getBoundingClientRect();
      const center = (q: string) => rect(q).left + rect(q).width / 2;
      const left = rect(".field-mobile");
      const right = rect(".field-account summary");
      const card = rect(".priority-list");
      const first = rect(".field-scope label:first-child select");
      const second = rect(".field-scope label:last-child select");
      return [left.left - (innerWidth - right.right), first.left - card.left, second.right - card.right,
        first.top - second.top, first.width - second.width, left.left - card.left,
        center(".field-mobile") - center(".priority-list li svg:first-child"),
        center(".field-account summary") - center(".priority-list li svg:last-child"),
        center(".field-account summary") - center(".priority-list .field-row-link svg"),
        document.body.scrollWidth - innerWidth];
    });
    expect(positions.map(Math.abs).every((n) => n <= 1), JSON.stringify({width,positions})).toBe(true);
  }
});

test("an admin must confirm a Gmail address for the active tenant", async ({ page }) => {
  await session(page);
  const writes: object[] = [];
  await page.route("**/api/tenants/lampung/members", (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: [] });
    expect(r.request().headers()["x-csrf-token"]).toBe("test");
    const body = r.request().postDataJSON();
    writes.push(body);
    return r.fulfill({ status: 201, json: { email: body.email, role: "auditor" } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: id.members }).click();
  await page.setViewportSize({ width: 360, height: 800 });
  const input = page.getByLabel(id.memberGmail);
  await expect(input).toBeVisible();
  const scope = await page.locator(".field-scope select").boundingBox();
  const records = await page.locator(".records").boundingBox();
  expect(scope!.width).toBeCloseTo(records!.width, 0);
  const add = page.getByRole("button", { name: id.memberAdd });
  await input.fill("example@example.test");
  await add.click();
  await expect(page.getByText(id.memberGmailOnly)).toBeVisible();
  await input.fill("Example.Test@gmail.com");
  page.once("dialog", (d) => d.dismiss());
  await add.click();
  expect(writes).toEqual([]);
  page.once("dialog", async (d) => {
    expect(d.message()).toContain("Lampung");
    expect(d.message()).toContain("example.test@gmail.com");
    await d.accept();
  });
  await add.click();
  await expect(page.locator("table")).toContainText(id.auditor);
  expect(writes).toEqual([{email: "example.test@gmail.com"}]);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360);
});

test("national coverage and tenant scope stay distinct", async ({ page }) => {
  await session(page);
  await page.goto("/");
  const province = page.getByRole("combobox", { name: id.fieldProvince, exact: true });
  await expect(province.locator("option")).toHaveCount(39);
  await expect(province).toHaveValue("");
  await expect(page.getByRole("heading", { name: id.fieldPriorityQueue })).toBeVisible();
  const priorities = page.locator(".priority-list li");
  await expect(priorities.first()).toContainText("KLB-01");
  await expect(page.locator(".area-chart dd")).toHaveText([
    "40,8 ha",
    "37 ha",
    "33,5 ha",
    "28,5 ha",
  ]);
  await expect(page.locator(".field-totals dd")).toHaveText(["4", "5", "139,8 ha", "5"]);
  await province.selectOption("61");
  await expect(page.locator(".area-chart dd")).toHaveText(["33,5 ha"]);
  await expect(priorities).toHaveCount(1);
  await expect(priorities.first()).toContainText("KLB-01");
  await page.getByRole("button", { name: id.fieldBlocks, exact: true }).click();
  await expect(province).toHaveValue("61");
  await page.getByRole("button", { name: "Blok KLB-01" }).click();
  await expect(page.getByRole("heading", { name: "Blok KLB-01" })).toBeFocused();
  await expect(page.getByText(id.fieldSlope, { exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: id.choose, exact: true }).selectOption("bengkulu");
  await expect(page.getByRole("heading", { name: id.fieldOverview, exact: true })).toBeVisible();
  await expect(province).toHaveValue("");
  await expect(page.getByRole("button", { name: id.members, exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: id.audit, exact: true })).toHaveCount(0);
  await province.selectOption("61");
  await expect(page.getByText(id.fieldNoProvince)).toBeVisible();
  await province.selectOption("17");
  await page.getByRole("button", { name: id.fieldAlerts, exact: true }).click();
  await expect(page.getByText(id.fieldNoAlerts)).toBeVisible();
});

test("mobile filter draft applies, cancels and resets; detail preserves applied filters", async ({
  page,
}) => {
  await session(page);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  await page.getByRole("combobox", { name: id.choose, exact: true }).selectOption("lampung");
  await page.getByRole("button", { name: id.fieldMenuOpen }).click();
  await page.getByRole("button", { name: id.fieldAlerts, exact: true }).click();
  const open = () => page.getByRole("button", { name: new RegExp("^" + id.fieldFilters) }).click();
  await open();
  const panel = page.getByRole("dialog", { name: id.fieldFilters });
  await panel.getByRole("combobox", { name: id.fieldEstate, exact: true }).selectOption("RIA");
  await panel.getByRole("combobox", { name: id.fieldKind, exact: true }).selectOption("weather");
  await panel.getByRole("combobox", { name: id.fieldPriority, exact: true }).selectOption("medium");
  await panel.getByLabel(id.fieldFrom).fill("2026-12-28");
  await panel.getByLabel(id.fieldTo).fill("2026-12-27");
  await expect(panel.getByRole("alert")).toHaveText(id.fieldDateError);
  await expect(panel.getByRole("button", { name: id.fieldApply })).toBeDisabled();
  await panel.getByLabel(id.fieldTo).fill("2026-12-28");
  await panel.getByRole("button", { name: id.fieldApply }).click();
  await expect(panel).not.toBeVisible();
  await expect(page.getByRole("button", { name: /5 aktif/ })).toBeVisible();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(2);
  await page.getByRole("button", { name: id.fieldTitleWeather }).click();
  await expect(page.getByRole("heading", { name: id.fieldTitleWeather })).toBeFocused();
  await expect(page.getByRole("heading", { name: id.fieldChecklist })).toBeVisible();
  await expect(page.getByText(id.fieldSourceWeather, { exact: true })).toBeVisible();
  await expect(page.getByText(id.fieldReadOnly)).toBeVisible();
  await page.getByRole("button", { name: id.fieldBack }).click();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(2);
  await open();
  await expect(panel.getByRole("combobox", { name: id.fieldKind, exact: true })).toHaveValue(
    "weather",
  );
  await panel.getByRole("button", { name: id.fieldReset }).click();
  await panel.getByRole("button", { name: id.fieldCancel }).click();
  await expect(page.getByRole("button", { name: /5 aktif/ })).toBeVisible();
  await open();
  await panel.getByRole("button", { name: id.fieldReset }).click();
  await panel.getByRole("button", { name: id.fieldApply }).click();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(6);
  await page.getByRole("button", { name: id.fieldMenuOpen }).click();
  await expect(page.getByRole("button", { name: id.members, exact: true })).toBeVisible();
});

test("search, navigation and detail fit the supported themes, locales and widths", async ({
  page,
}) => {
  await session(page);
  await page.goto("/");
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [locale, catalog] of [
      ["id-ID", id],
      ["en-US", en],
      ["zh-CN", zh],
    ] as const) {
      await page.locator(".lang select").selectOption(locale);
      for (const dark of [true, false]) {
        const current = await page.locator("html").getAttribute("data-theme");
        if (current !== (dark ? "dark" : "light"))
          await page.getByRole("button", { name: dark ? catalog.dark : catalog.light }).click();
        if (width <= 1024) await page.getByRole("button", { name: catalog.fieldMenuOpen }).click();
        const nav = page.getByRole("navigation", { name: catalog.fieldNav });
        await nav.getByRole("button", { name: catalog.fieldBlocks, exact: true }).focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("table", { name: catalog.fieldBlocks })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
        await page.getByLabel(catalog.fieldSearch).fill("LPG-02");
        const detail = page.getByRole("button", { name: /LPG-02/ });
        await detail.focus();
        await expect(detail).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("heading", { level: 1 })).toContainText("LPG-02");
        await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
        await page.getByRole("button", { name: catalog.fieldBack }).click();
        await expect(page.getByLabel(catalog.fieldSearch)).toHaveValue("LPG-02");
        if (width <= 1024) await page.getByRole("button", { name: catalog.fieldMenuOpen }).click();
        await nav.getByRole("button", { name: catalog.fieldOverview }).click();
      }
    }
  }
});

test("loading, retry, reduced motion and audit-only navigation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await session(page, [{ ...lampung, role: "auditor", permissions: ["workspace", "audit"] }]);
  let attempts = 0;
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/tenants/lampung/workspace", async (route) => {
    if (++attempts === 1) {
      await pending;
      await route.fulfill({ status: 503, json: { code: "offline" } });
      return;
    }
    await route.fulfill({ json: { name: "Lampung", latitude: -5.43, longitude: 105.25 } });
  });
  await page.goto("/");
  await expect(page.locator(".field-content").getByRole("status")).toHaveText(id.loading);
  release();
  await expect(page.getByRole("alert").filter({ hasText: id.fieldLoadError })).toBeVisible();
  await page.getByRole("button", { name: id.retry, exact: true }).click();
  await expect(page.getByRole("button", { name: id.audit, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: id.members, exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: id.fieldTitleLand }).click();
  await expect(page.locator(".field-detail")).toHaveCSS("animation-name", "none");
});

test("sidebar, drawer, chart and estate plans respect scope, focus and return position", async ({
  page,
}) => {
  await session(page);
  await page.goto("/");
  const collapse = page.getByRole("button", { name: id.fieldCollapse });
  const sidebar = page.locator(".field-sidebar");
  const regular = await sidebar.boundingBox();
  await collapse.click();
  await expect(page.getByRole("button", { name: id.fieldExpand })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  expect((await sidebar.boundingBox())!.width).toBeLessThan(regular!.width);
  await sidebar.getByRole("button", { name: id.fieldMap, exact: true }).click();
  await expect(page.locator(".estate-plan")).toHaveCount(4);
  await expect(page.locator(".estate-plan").first()).toContainText("Lampung");
  await expect(page.locator(".estate-preview .parcel")).toHaveCount(5);
  const open = page.getByRole("button", { name: id.fieldMenuOpen });
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 640 });
    await open.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
    await open.click();
    await page.getByRole("button", { name: id.fieldOverview, exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", { name: id.fieldMapLink }).click();
    await expect(page.getByText(id.fieldMapNote)).toBeVisible();
    const parcel = page.locator("#estate-SLB");
    await parcel.focus();
    const y = await page.evaluate(() => window.scrollY);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Kebun SLB" })).toBeFocused();
    await page.locator(".estate-viewport button").click();
    await expect(page.getByRole("heading", { name: "Blok SLB-01" })).toBeFocused();
    await page.getByRole("button", { name: id.estateBack }).click();
    await expect(page.getByRole("heading", { name: "Kebun SLB" })).toBeFocused();
    await page.getByRole("button", { name: id.fieldMapBack }).click();
    await expect(parcel).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  const province = page.getByRole("combobox", { name: id.fieldProvince, exact: true });
  await province.selectOption("18");
  await expect(page.locator(".estate-plan")).toHaveCount(1);
  await expect(page.locator(".estate-preview .parcel")).toHaveCount(2);
  await province.selectOption("11");
  await expect(page.locator(".estate-plan")).toHaveCount(0);
  await expect(page.getByText(id.fieldNoProvince)).toBeVisible();
  await page.getByRole("combobox", { name: id.choose, exact: true }).selectOption("bengkulu");
  await page.getByRole("button", { name: id.fieldMapLink }).click();
  await expect(page.locator(".estate-preview .parcel")).toHaveCount(3);
  await expect(page.locator("#estate-LPG")).toHaveCount(0);
});

test("map separates the title from the responsive panel and aligns the navigation rail", async ({
  page,
}) => {
  await session(page);
  await page.goto("/");
  await page
    .locator(".field-sidebar")
    .getByRole("button", { name: id.fieldMap, exact: true })
    .click();
  await expect(page.locator(".estate-plan")).toHaveCount(4);
  for (const width of [1025, 1366, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 960 });
    for (const compact of [false, true]) {
      const geometry = await page.evaluate(() => {
        const bounds = (selector: string) =>
          document.querySelector(selector)!.getBoundingClientRect();
        const center = (rect: DOMRect) => rect.left + rect.width / 2;
        return {
          toggle: center(bounds(".field-desktop svg")),
          slot: bounds(".field-menu-slot").width,
          rail: bounds(".field-sidebar").width,
          left: bounds(".field-sidebar").left,
          brand: bounds("header .brand").left,
          buttons: [...document.querySelectorAll(".field-desktop, .field-sidebar button")].map(
            (button) => {
              const { left, right } = button.getBoundingClientRect();
              return [left, bounds(".field-menu-slot").right - right];
            },
          ),
          icons: [...document.querySelectorAll(".field-sidebar button svg")].map((icon) =>
            center(icon.getBoundingClientRect()),
          ),
        };
      });
      for (const x of geometry.icons) expect(x).toBeCloseTo(geometry.toggle, 1);
      expect(geometry.left).toBe(0);
      expect(geometry.slot).toBe(76);
      expect(geometry.toggle).toBe(38);
      expect(geometry.brand).toBeGreaterThan(geometry.slot);
      if (compact) {
        expect(geometry.rail).toBe(geometry.slot);
        for (const margins of geometry.buttons) expect(margins).toEqual([16, 16]);
      }
      await page.locator(".field-desktop").click();
    }
  }
  for (const [width, columns] of [
    [1920, 3],
    [1440, 3],
    [1024, 2],
    [768, 2],
    [390, 1],
    [320, 1],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.evaluate(() => {
      const bounds = (selector: string) =>
        document.querySelector(selector)!.getBoundingClientRect();
      const panel = bounds(".map-panel");
      const scope = bounds(".map-panel .field-scope");
      const grid = bounds(".estate-plans");
      const heading = bounds(".field-title");
      const tiles = [...document.querySelectorAll(".estate-plan")].map((el) =>
        el.getBoundingClientRect(),
      );
      return {
        separated: heading.bottom < panel.top && panel.top < scope.top && scope.bottom < grid.top,
        aligned: Math.abs(grid.right - scope.right) < 1 && Math.abs(heading.left - panel.left) < 1,
        columns: tiles.filter((tile) => tile.top === tiles[0].top).length,
        fits:
          tiles.every((tile) => tile.right <= panel.right && tile.bottom <= panel.bottom) &&
          document.documentElement.scrollWidth <= window.innerWidth,
      };
    });
    expect(layout, String(width)).toEqual({ separated: true, aligned: true, columns, fits: true });
  }
});

test("overview, blocks and alerts align the scope row above the data", async ({ page }) => {
  await session(page);
  await page.goto("/");
  for (const name of [id.fieldOverview, id.fieldBlocks, id.fieldAlerts]) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator(".field-sidebar").getByRole("button", { name, exact: true }).click();
    await expect(page.locator(".field-overview, .field-register")).toBeVisible();
    for (const width of [1920, 1440, 1366, 1280, 1025, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const alignment = await page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
        const title = box(".field-title");
        const [organization, province] = Array.from(
          document.querySelectorAll(".field-controls .field-scope select"),
          (el) => el.getBoundingClientRect(),
        );
        const data = box(".field-overview, .field-register");
        const filters = Array.from(
          document.querySelectorAll(".field-toolbar :is(input,select,button)"),
          (el) => el.getBoundingClientRect(),
        ).filter((rect) => rect.width);
        return {
          separated: title.bottom < organization.top && province.bottom < data.top,
          paired: organization.top === province.top && organization.right < province.left,
          rightAligned: Math.abs(province.right - data.right) < 1,
          aligned: filters.every((filter) =>
            window.innerWidth < 700
              ? filter.top > province.bottom
              : filter.bottom === province.bottom && filter.right < organization.left,
          ),
          fits: document.documentElement.scrollWidth <= window.innerWidth,
        };
      });
      expect(alignment, name + " " + width).toEqual({
        separated: true,
        paired: true,
        rightAligned: true,
        aligned: true,
        fits: true,
      });
    }
  }
});

test("estate first, then individual blocks via the map or legend", async ({ page }) => {
  await session(page);
  await page.goto("/");
  await page.getByRole("button", { name: id.fieldMapLink }).click();
  await page.locator("#estate-LPG .parcel").last().click();
  const map = page.locator(".estate-map");
  await expect(map).toHaveCount(1);
  await expect(page.locator(".estate-preview")).toHaveCount(0);
  const legend = page.locator(".map-legend");
  const viewport = page.locator(".estate-viewport");
  for (const width of [1920, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(viewport.locator("button")).toHaveCount(2);
    for (const id of ["LPG-01", "LPG-02"]) {
      await expect(viewport).toContainText(id);
      await expect(legend).toContainText(id);
    }
    const plan = (await viewport.boundingBox())!;
    const key = (await legend.boundingBox())!;
    if (width >= 1024) expect(key.x).toBeGreaterThan(plan.x + plan.width);
    else expect(key.y).toBeGreaterThan(plan.y + plan.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  for (const key of [
    "mapWater",
    "majorContour",
    "minorContour",
    "farmRoad",
    "asphaltRoad",
    "mainRoad",
    "crossRoad",
  ] as const) {
    const layer = viewport.locator('[data-layer="' + key + '"]');
    const checkbox = legend.getByRole("checkbox", { name: id[key], exact: true });
    // Straight SVG roads can have zero bounding width or height despite a painted stroke.
    const path = layer.first().locator("path").first();
    await expect(path).toHaveCSS("visibility", "visible");
    await expect(path).not.toHaveCSS("stroke", "none");
    expect(await path.evaluate((el: SVGPathElement) => el.getTotalLength())).toBeGreaterThan(0);
    const label = viewport.locator('[data-road="' + key + '"]');
    if (key.endsWith("Road")) await expect(label).toBeVisible();
    await checkbox.uncheck();
    await expect(label).toHaveCount(0);
    await expect(layer).toHaveCount(0);
    await expect(legend.getByRole("checkbox", { checked: true })).toHaveCount(6);
    await checkbox.check();
  }
  await expect(viewport.locator('[data-layer="majorContour"] path').first()).toHaveCSS(
    "stroke-width",
    "2px",
  );
  await expect(viewport.locator('[data-layer="minorContour"] path').first()).toHaveCSS(
    "stroke-width",
    "1px",
  );
  await legend.getByLabel("Vegetasi LPG-02").selectOption("oilPalm");
  await legend.getByLabel("Warna LPG-02").selectOption("blueColor");
  const second = viewport.locator(".parcel").last();
  await expect(second).toHaveAttribute("data-color", "blueColor");
  await expect(second).toHaveAttribute("data-cover", "oilPalm");
  await expect(viewport.locator(".parcel").first()).toHaveAttribute("data-cover", "cultivated");
  await page.getByRole("button", { name: id.mapZoomIn }).click();
  await expect.poll(() => viewport.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await page.getByRole("button", { name: id.mapFit }).click();
  await expect.poll(() => viewport.evaluate((el) => el.scrollWidth === el.clientWidth)).toBe(true);
  await legend.getByRole("button", { name: /LPG-02/ }).click();
  await expect(page.getByRole("heading", { name: "Blok LPG-02" })).toBeFocused();
  await expect(page.getByText(id.oilPalm, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: id.estateBack }).click();
  await expect(legend.getByLabel("Vegetasi LPG-02")).toHaveValue("oilPalm");
  await legend.getByRole("button", { name: id.mapReset }).click();
  await expect(legend.getByLabel("Vegetasi LPG-02")).toHaveValue("mixedCover");
  await expect(legend.getByLabel("Warna LPG-02")).toHaveValue("autoColor");
  await viewport.getByRole("button", { name: /LPG-01/ }).click();
  await expect(page.getByRole("heading", { name: "Blok LPG-01" })).toBeFocused();
  await page.getByRole("button", { name: id.estateBack }).click();
  await page.getByRole("combobox", { name: id.fieldProvince, exact: true }).selectOption("61");
  await expect(map).toHaveCount(0);
  await expect(page.locator("#estate-KLB")).toBeVisible();
});

test("alert search works by title or block and survives detail navigation", async ({ page }) => {
  await session(page);
  await page.goto("/");
  await page.getByRole("button", { name: id.fieldAllAlerts }).click();
  const query = page.getByLabel(id.fieldAlertSearch);
  await query.fill(id.fieldTitleWeather.toLowerCase());
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(3);
  await query.fill("lpg-02");
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(2);
  await page.getByRole("button", { name: id.fieldTitleWeather }).click();
  await page.getByRole("button", { name: id.fieldBack }).click();
  await expect(query).toHaveValue("lpg-02");
  await query.fill("unknown");
  await expect(page.getByText(id.fieldNoMatches)).toBeVisible();
  await page.getByRole("button", { name: id.fieldBlocks, exact: true }).click();
  await expect(page.getByLabel(id.fieldSearch)).toHaveValue("");
});

async function openPlan(page: Page, estate = "LPG") {
  await page.getByRole("button", { name: id.fieldMapLink }).click();
  await page.locator("#estate-" + estate).click();
}

function legendEntries(page: Page) {
  return page.evaluate(() =>
    Object.entries(localStorage).filter(([k]) => k.startsWith("plantiq:legend:")),
  );
}

test("legend stores only changes, scoped by account, tenant and estate", async ({ page }) => {
  await session(page);
  await page.goto("/");
  await openPlan(page);
  expect(await legendEntries(page)).toHaveLength(0);
  const crop = page.getByLabel("Vegetasi LPG-01");
  const color = page.getByLabel("Warna LPG-01");
  const road = page.getByRole("checkbox", { name: id.mainRoad });
  const reset = page.getByRole("button", { name: id.mapReset });
  const tenant = page.getByRole("combobox", { name: id.choose, exact: true });
  await crop.selectOption("oilPalm");
  await color.selectOption("blueColor");
  await road.uncheck();
  const entries = await legendEntries(page);
  expect(entries).toHaveLength(1);
  const [key, raw] = entries[0];
  expect(key).toMatch(/^plantiq:legend:v1:[a-f0-9]{1,16}$/);
  expect(JSON.parse(raw)).toEqual({
    styles: { "LPG-01": { cover: "oilPalm", color: "blueColor" } },
    hidden: { LPG: ["mainRoad"] },
  });
  expect(new TextEncoder().encode(raw).length).toBeLessThan(128);
  await page.reload();
  await openPlan(page);
  await expect(crop).toHaveValue("oilPalm");
  await expect(color).toHaveValue("blueColor");
  await expect(road).not.toBeChecked();
  await tenant.selectOption("bengkulu");
  await openPlan(page, "BKL");
  await expect(road).toBeChecked();
  await page.getByLabel("Vegetasi BKL-01").selectOption("coffee");
  expect(await legendEntries(page)).toHaveLength(2);
  await tenant.selectOption("lampung");
  await openPlan(page);
  await expect(color).toHaveValue("blueColor");
  await expect(road).not.toBeChecked();
  await page.getByRole("button", { name: id.fieldMapBack }).click();
  await page.locator("#estate-RIA").click();
  await expect(road).toBeChecked();
  await road.uncheck();
  await page.getByRole("button", { name: id.fieldMapBack }).click();
  await page.locator("#estate-LPG").click();
  await reset.click();
  await expect(crop).toHaveValue("cultivated");
  await expect(road).toBeChecked();
  await page.reload();
  await openPlan(page, "RIA");
  await expect(road).not.toBeChecked();
  await reset.click();
  expect(await legendEntries(page)).toHaveLength(1);
  await tenant.selectOption("bengkulu");
  await openPlan(page, "BKL");
  await expect(page.getByLabel("Vegetasi BKL-01")).toHaveValue("coffee");
  await page.route("**/api/session", (route) =>
    route.fulfill({ json: { email: "other@example.test", csrf: "other", tenants: [bengkulu] } }),
  );
  await page.reload();
  await openPlan(page, "BKL");
  await expect(page.getByLabel("Vegetasi BKL-01")).toHaveValue("cultivated");
});

test("invalid legend entries and failed writes leave the map usable", async ({ page }) => {
  await session(page);
  await page.goto("/");
  await openPlan(page);
  const crop = page.getByLabel("Vegetasi LPG-01");
  await crop.selectOption("rubber");
  const [[key]] = await legendEntries(page);
  for (const invalid of [
    "{",
    JSON.stringify({ styles: { "LPG-01": { cover: "unknown" } }, hidden: { LPG: ["invalid"] } }),
  ]) {
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [key, invalid]);
    await page.reload();
    await openPlan(page);
    await expect(crop).toHaveValue("cultivated");
    await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(7);
  }
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await crop.selectOption("forest");
  await expect(crop).toHaveValue("forest");
  await expect(page.getByText(id.mapTemporary)).toBeVisible();
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
  });
  await page.reload();
  await openPlan(page);
  await expect(page.getByText(id.mapTemporary)).toBeVisible();
  await crop.selectOption("coffee");
  await expect(crop).toHaveValue("coffee");
});
