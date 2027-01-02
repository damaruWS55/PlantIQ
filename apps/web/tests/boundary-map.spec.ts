import { expect, test, type Page } from "@playwright/test";
import id from "../../../locales/id-ID.json";
import { provinces } from "../app/field-data";
import { mapFrame } from "../app/province-frames";

function shape(code: string, x: number, width: number, featureType = "block") {
  return {
    type: "Feature",
    id: code,
    properties: {
      code,
      province: "18",
      featureType,
      origin: "synthetic",
      source: "QA fixture",
      areaM2: 25400,
      revision: 11,
      state: "approved",
    },
    geometry: {
      type: "MultiPolygon",
      coordinates: [
        [
          [
            [x, -5],
            [x + width, -5],
            [x + width, -4.997],
            [x, -4.997],
            [x, -5],
          ],
        ],
      ],
    },
  };
}

async function openMap(page: Page, empty = false, cluster = false) {
  const tenants = [
    {
      id: "lampung",
      name: "Lampung",
      role: "admin",
      permissions: ["workspace", "gis", "gisWrite"],
    },
    { id: "bengkulu", name: "Bengkulu", role: "auditor", permissions: ["workspace", "gis"] },
  ];
  await page.context().addCookies([
    { name: "plantiq_local", value: "fixture", url: "http://127.0.0.1:3100", httpOnly: true },
  ]);
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { email: "gis@example.test", csrf: "test", tenants } }),
  );
  await page.route("**/api/tenants/*/workspace", (r) =>
    r.fulfill({ json: { latitude: -5, longitude: 105 } }),
  );
  await page.route("https://tile.openstreetmap.org/**", (r) =>
    r.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e6ead3"/></svg>',
    }),
  );
  await page.route("**/api/tenants/*/gis?*", (r) => {
    const url = new URL(r.request().url());
    const p = url.searchParams;
    if (cluster) {
      const features = [105, 105.009, 120].flatMap((x, index) => [
        shape("E-" + index, x, 0.003, "estate"),
        shape("B-" + index, x, 0.003),
      ]);
      return r.fulfill({ json: { type: "FeatureCollection", features, nextBefore: null } });
    }
    const noData = empty || url.pathname.includes("bengkulu") || p.get("province") === "11";
    const second = p.get("before") === "9";
    return r.fulfill({
      json: {
        type: "FeatureCollection",
        features: noData
          ? []
          : second
            ? [shape("B-02", 105.04, 0.003)]
            : [shape("E-01", 105, 0.043, "estate"), shape("B-01", 105, 0.003)],
        nextBefore: noData || second ? null : 9,
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: id.fieldMapLink }).click();
  await expect(page.locator(".gis-target .ol-viewport")).toHaveCount(1);
}

test("approved paginated features follow viewport, account preferences and tenant scope", async ({
  page,
}) => {
  await openMap(page);
  const list = page.locator(".gis-list button");
  await expect(list).toHaveCount(2);
  await expect(page.getByText(id.gisSimulation)).toBeVisible();
  await list.first().click();
  await expect(page.locator(".gis-selected")).toContainText("2,54 ha");
  await expect(list).toHaveCount(1);
  await page.getByTitle(id.gisFit).click();
  await expect(list).toHaveCount(2);
  await page.getByTitle(id.gisLayers).click();
  await page.getByLabel(id.gisCodes).uncheck();
  await page.getByRole("button", { name: id.gisPlans }).click();
  await expect(page.locator(".estate-plans")).toBeVisible();
  await page.getByRole("button", { name: id.gisMap }).click();
  await page.getByTitle(id.gisLayers).click();
  await expect(page.getByLabel(id.gisCodes)).not.toBeChecked();
  await page.getByRole("combobox", { name: id.fieldProvince, exact: true }).selectOption("11");
  await expect(page.getByText(id.gisEmpty)).toBeVisible();
  await expect(list).toHaveCount(0);
  await page.getByRole("combobox", { name: id.choose, exact: true }).selectOption("bengkulu");
  await page.getByRole("button", { name: id.fieldMapLink }).click();
  await expect(page.getByText(id.gisEmpty)).toBeVisible();
  await expect(page.getByTitle(id.gisDraw)).toHaveCount(0);
  await page.getByTitle(id.gisLayers).click();
  await expect(page.getByLabel(id.gisCodes)).toBeChecked();
});

test("all province frames are distinct and within Indonesia", () => {
  const frames = Object.keys(provinces).map(mapFrame);
  expect(new Set(frames.map((f) => f.join(","))).size).toBe(38);
  const [west, south, east, north] = mapFrame("");
  for (const [w, s, e, n] of frames) {
    expect(w >= west && w < e && e <= east && s >= south && s < n && n <= north).toBeTruthy();
  }
});

test("empty GIS follows province changes and restores the selected area after a pan", async ({ page }) => {
  await page.setViewportSize({ width: 932, height: 840 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openMap(page, true);
  const picker = page.getByRole("combobox", { name: id.fieldProvince, exact: true });
  const canvas = page.locator(".gis-target");
  async function checkCenter(lat: number, lon: number) {
    await expect(page.getByText(id.gisEmpty)).toBeVisible();
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    const point = page.getByLabel(id.gisPoint);
    await expect(point).toBeVisible();
    const [y, x] = (await point.inputValue()).split(",").map(Number);
    await page.mouse.up();
    expect(Math.abs(y - lat)).toBeLessThan(0.2);
    expect(Math.abs(x - lon)).toBeLessThan(0.2);
    await page.locator(".gis-point button").last().click();
  }
  await picker.selectOption("18");
  await checkCenter(-4.95, 104.76);
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 70, box.y + 80, { steps: 10 });
  await page.mouse.up();
  await page.getByTitle(id.gisFitProvince).click();
  await checkCenter(-4.95, 104.76);
  await page.setViewportSize({ width: 390, height: 844 });
  await picker.selectOption("17");
  await checkCenter(-3.9, 102.41);
  await picker.selectOption("92");
  await checkCenter(-1.13, 131.42);
  await picker.selectOption("");
  await checkCenter(-2.53, 117.75);
});

test("tap a cluster on a phone, then tap a block and expand the source", async ({ browser, baseURL }) => {
  const page = await browser.newPage({
    baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce",
  });
  try {
    await openMap(page, false, true);
    const canvas = page.locator(".gis-target");
    const rows = page.locator(".gis-list button");
    await expect(rows).toHaveCount(3);
    const { width, height } = (await canvas.boundingBox())!;
    // The two western estates start in one marker at the padded left edge.
    await canvas.tap({ position: { x: 60, y: height / 2 } });
    await expect(rows).toHaveCount(2);
    await canvas.tap({ position: { x: 58 + (width - 116) / 8, y: height / 2 } });
    await expect(page.locator(".gis-selected")).toContainText("B-0");
    await page.locator(".gis-selected summary").tap();
    await expect(page.getByText("QA fixture")).toBeVisible();
  } finally {
    await page.close();
  }
});

test("phone, tablet and desktop keep the map, layers, scale and attribution in bounds", async ({
  page,
}) => {
  await openMap(page);
  await page.getByTitle(id.gisLayers).click();
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator(".ol-scale-line-inner")).toHaveText(/m/);
    await expect(page.locator(".gis-credit")).toHaveAttribute(
      "href",
      "https://www.openstreetmap.org/copyright",
    );
    const rects = await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const credit = box(".gis-credit");
      const scale = box(".ol-scale-line");
      const side = box(".gis-side");
      const map = box(".gis-canvas");
      return [
        box(".map-panel").right <= innerWidth,
        map.width >= 240,
        side.right <= innerWidth,
        side.top >= map.bottom || side.left >= map.right,
        scale.right <= credit.left || scale.bottom <= credit.top,
        credit.right <= map.right,
        credit.bottom <= map.bottom,
        box(".gis-right").right <= map.right,
      ];
    });
    expect(rects.every(Boolean), String(width) + JSON.stringify(rects)).toBe(true);
  }
});

test("GeoJSON and KML preview the same boundary without automatic writes", async ({ page }) => {
  await openMap(page, true);
  let writes = 0;
  await page.route("**/api/tenants/lampung/gis", (r) => {
    writes++;
    return r.abort();
  });
  const geo = shape("test", 105, 0.003).geometry;
  const coords = geo.coordinates[0][0].map(([x, y]) => [x, y, 0].join(",")).join(" ");
  const kml =
    '<kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><Polygon>' +
    "<outerBoundaryIs><LinearRing><coordinates>" +
    coords +
    "</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>";
  const results = [];
  for (const [name, text] of [
    ["plot.geojson", JSON.stringify(geo)],
    ["plot.kml", kml],
  ]) {
    await page.getByTitle(id.gisDraw).click();
    const file = page.locator(".gis-sketch input[type=file]");
    await file.setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from("invalid") });
    await expect(page.getByText(id.gisInvalid)).toBeVisible();
    await file.setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
    await expect(page.locator(".gis-sketch strong")).toContainText("ha");
    results.push(await page.locator(".gis-sketch strong").innerText());
    await page.locator(".gis-actions").getByText(id.fieldCancel).click();
  }
  expect(results[0]).toEqual(results[1]);
  expect(writes).toEqual(0);
});

test("mobile imagery uses the last clear scene and separates sources", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const raster = { width: 1, height: 1, extent: [11688546, -557306, 11688880, -556970],
    quality: "AQ==", NDVI: "pA==", NDMI: "dA==", NDWI: "Pw==", EVI: "nQ==" };
  const scene = { source: "sentinel-2-l2a", platform: "Sentinel-2", resolution: 10,
    coverage: 0.8, means: { NDVI: 0.65, EVI: 0.4, NDMI: 0.15, NDWI: -0.4 } };
  await page.route("**/gis/imagery?*", (r) => {
    expect(new URL(r.request().url()).searchParams.get("revision")).toBe("11");
    return r.fulfill({ json: { origin: "synthetic", provisional: false, status: "unknown",
      checked: null, images: { cloudy: { ...raster, quality: "Ag==" }, clear: raster },
      observations: [
        { ...scene, scene: "cloudy", captured: "2026-12-27T03:00:00Z", coverage: 0.05, means: null },
        { ...scene, scene: "clear", captured: "2026-12-17T03:00:00Z" },
        { ...scene, source: "landsat-c2-l2", platform: "Landsat", resolution: 30,
          scene: "earlier", captured: "2026-12-10T03:00:00Z" },
      ] } });
  });
  await openMap(page);
  await page.locator(".gis-list button").first().click();
  await page.locator(".sat-open").click();
  await expect(page.locator(".sat-body")).toContainText(id.satUnknown);
  await expect(page.locator(".sat-tabs [aria-pressed=true]")).toContainText("NDVI");
  const positions = await page.locator(".sat-tabs button").evaluateAll((buttons) =>
    buttons.map((b) => b.getBoundingClientRect().left));
  expect(positions.slice(0, 2)).toEqual(positions.slice(2));
  expect(positions[0]).toBeLessThan(positions[1]);
  for (const index of ["EVI", "NDMI", "NDWI"]) {
    await page.locator(".sat-tabs button").filter({ hasText: index }).click();
    await expect(page.locator(".sat-tabs [aria-pressed=true]")).toContainText(index);
  }
  await page.locator(".sat-history summary").click();
  await expect(page.locator(".sat-list div")).toHaveCount(2);
  await expect(page.locator(".sat-list")).not.toContainText("Δ");
  await expect(page.locator(".sat-history svg rect")).toHaveCount(1);
  await page.getByText(id.satInspect).click();
  await expect(page.locator(".sat-tabs")).toHaveCount(0);
  await expect(page.locator(".sat-body")).toContainText(id.satQuality);
  await page.getByText(id.satReturn).click();
  expect(await page.locator(".sat").evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
});

test("tile failure keeps attribution, overlays and coordinate selection", async ({ page }) => {
  await openMap(page);
  await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
  await page.locator(".gis-list button").first().click();
  await expect(page.getByText(id.gisTilesFailed)).toBeVisible();
  await expect(page.locator(".gis-credit")).toBeVisible();
  await expect(page.locator(".gis-selected")).toContainText("B-01");
  const canvas = (await page.locator(".gis-target").boundingBox())!;
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
  await page.mouse.down();
  await expect(page.getByLabel(id.gisPoint)).toHaveValue(/^-4\.\d+, 105\.\d+/);
  await page.mouse.up();
});

test("local demo reads the tenant's approved GeoJSON through the web proxy", async ({ page }) => {
  const password = process.env.DEMO_PASSWORD;
  if (!password) throw new Error("Set DEMO_PASSWORD for the isolated demo");
  await page.route("https://tile.openstreetmap.org/**", (route) => route.abort());
  await page.goto("/");
  await page.getByLabel(id.email).fill("admin@example.test");
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: id.login, exact: true }).click();
  const response = page.waitForResponse(/\/api\/tenants\/[^/]+\/gis\?/);
  await page.getByRole("button", { name: id.fieldMapLink }).click();
  const result = await response;
  expect(result.status()).toBe(200);
  expect((await result.json()).type).toBe("FeatureCollection");
  await expect(page.locator(".gis-target canvas").first()).toBeVisible();
  await expect(page.locator(".gis-side")).not.toContainText(id.fieldLoadError);
});

test.describe("phone tools", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  test("measure, clear, undo a vertex and explicitly save a synthetic draft", async ({ page }) => {
    await openMap(page, true);
    await expect(page.getByText(id.gisEmpty)).toBeVisible();
    const canvas = page.locator(".gis-target");
    const tap = (x: number, y: number) => canvas.tap({ position: { x, y } });
    await page.getByTitle(id.gisMeasure).tap();
    await tap(90, 145);
    await tap(220, 250);
    await page.getByRole("button", { name: id.gisFinish }).tap();
    await expect(page.getByText(id.gisEstimate)).toBeVisible();
    await page.locator(".gis-actions").getByText(id.fieldCancel).tap();
    await expect(page.getByText(id.gisEstimate)).toHaveCount(0);
    await page.getByTitle(id.gisDraw).tap();
    await tap(90, 145);
    await tap(220, 145);
    await tap(220, 240);
    await page.getByText(id.gisUndo).tap();
    await expect(page.getByRole("button", { name: id.gisFinish })).toBeDisabled();
    await tap(120, 250);
    await page.getByRole("button", { name: id.gisFinish }).tap();
    await expect(page.locator(".gis-sketch strong")).toContainText("ha");
    await page.locator(".gis-sketch select[name=province]").selectOption("18");
    await page.getByLabel(id.gisCode).fill("test-01");
    await page.getByLabel(id.siteSource).fill("QA fixture");
    await page.route("**/api/tenants/lampung/gis", async (r) => {
      expect(r.request().headers()["x-csrf-token"]).toBe("test");
      const data = r.request().postDataJSON();
      expect(data).toMatchObject({
        kind: "create",
        origin: "synthetic",
        featureType: "estate",
        province: "18",
        code: "TEST-01",
        geometry: { type: "Polygon" },
      });
      const ring = data.geometry.coordinates[0];
      expect(ring).toHaveLength(4);
      expect(ring[0]).toEqual(ring[3]);
      expect(Math.abs(ring[0][0])).toBeLessThan(180);
      await r.fulfill({ status: 201, json: { state: "draft" } });
    });
    await page.getByText(id.gisSave).tap();
    await expect(page.getByText(id.gisSaved)).toBeVisible();
    await expect(page.locator(".gis-list button")).toHaveCount(0);
  });
});
