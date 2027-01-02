import { test, expect, type Page } from "@playwright/test";
import id from "../../../locales/id-ID.json";

async function review(page: Page, mode: "owner" | "own" | "overlap" | "draft" | "stale" = "owner") {
  const actor = {
    id: "one",
    name: "Lampung",
    role: "admin",
    permissions: ["workspace", "gis", "gisWrite"],
  };
  await page.context().addCookies([
    { name: "plantiq_local", value: "fixture", url: "http://127.0.0.1:3100", httpOnly: true },
  ]);
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { email: "gis@example.test", csrf: "fixture", tenants: [actor] } }),
  );
  await page.route("**/api/tenants/*/workspace", (r) =>
    r.fulfill({ json: { latitude: -5, longitude: 105 } }),
  );
  await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
  const shape = {
    type: "Polygon",
    coordinates: [
      [
        [105, -5],
        [105.01, -5],
        [105, -4.99],
        [105, -5],
      ],
    ],
  };
  const rows = ["estate", "block"].map((featureType, i) => ({
    type: "Feature",
    id: featureType,
    geometry: shape,
    properties: {
      province: "18",
      featureType,
      revision: 1 + i,
      hasEarlier: i > 0,
      version: 2,
      origin: "synthetic",
      code: i ? "SIM-01" : "SIM-EST",
      estate: i ? "estate" : null,
      source: "fixture",
      areaM2: 200000,
      canReview: mode !== "own",
      editedAt: "2027-01-01T12:00:00Z",
      state: mode === "draft" ? "draft" : "submitted",
      parentReady: !i || mode === "overlap",
      reason: "",
    },
  }));
  const writes: object[] = [];
  await page.route("**/api/tenants/one/gis**", async (r) => {
    const req = r.request();
    const q = new URL(req.url()).searchParams;
    if (req.method() === "POST") {
      const body = req.postDataJSON();
      writes.push(body);
      expect(req.headers()["x-csrf-token"]).toBe("fixture");
      if (mode === "stale") return r.fulfill({ status: 409, json: { code: "gisConflict" } });
      const row = rows.find((f) => f.id === body.feature)!.properties;
      row.state = body.decision ?? "submitted";
      row.version++;
      row.reason = body.reason;
      row.canReview = false;
      if (body.feature === "estate" && row.state === "approved")
        rows[1].properties.parentReady = true;
      return r.fulfill({ json: { state: row.state } });
    }
    const items =
      q.get("view") === "overlaps"
        ? mode === "overlap"
          ? [{ geometry: shape, properties: { revision: 2, neighbor: "B-02", areaM2: 60 } }]
          : []
        : rows.filter((f) => !q.has("feature") || f.id === q.get("feature"));
    return r.fulfill({
      json: { type: "FeatureCollection", features: q.get("province") === "11" ? [] : items },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: id.fieldMapLink }).click();
  await page.getByRole("button", { name: id.grTitle }).click();
  await expect(page.locator(".gr-map canvas").first()).toBeVisible();
  return writes;
}

test("reason, confirmation, estate before block and history across responsive layouts", async ({
  page,
}) => {
  const histories: string[] = [];
  page.on("request", (req) => {
    const params = new URL(req.url()).searchParams;
    if (params.get("view") === "history") histories.push(params.get("feature")!);
  });
  const writes = await review(page);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.locator(".gr-page").evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(
      true,
    );
    expect(
      await page.locator(".gis-mode").evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    ).toBe(true);
  }
  const choose = (code: string) =>
    page.locator(".gr-grid nav button").filter({ hasText: code }).click();
  await choose("SIM-01");
  await expect(page.getByText(id.grParent)).toBeVisible();
  await page.getByLabel(id.grReason).fill("checked");
  await expect(page.getByText(id.grApprove, { exact: true })).toBeDisabled();
  await choose("SIM-EST");
  await expect(page.getByLabel(id.grReason)).toHaveJSProperty("required", true);
  expect(await page.locator(".gr-form .required-mark").evaluate((el) =>
    getComputedStyle(el, "::after").content)).toBe('"*"');
  await expect(page.getByText(id.grApprove, { exact: true })).toBeDisabled();
  await page.getByLabel(id.grReason).fill("checked source");
  await page.getByText(id.grApprove, { exact: true }).click();
  expect(histories).not.toContain("estate");
  expect(histories).toContain("block");
  const modal = page.getByRole("dialog");
  await expect(modal).toContainText("checked source");
  await modal.getByText(id.fieldCancel).click();
  await expect(modal).toHaveCount(0);
  await expect(page.getByLabel(id.grReason)).toHaveValue("checked source");
  await page.getByText(id.grApprove, { exact: true }).click();
  expect(writes).toEqual([]);
  await page.getByText(id.grConfirm, { exact: true }).click();
  await expect(page.getByText(id.grDone)).toBeVisible();
  await expect(page.locator(".gr-detail h3")).toHaveText("SIM-01");
  await page.getByLabel(id.grReason).fill("check boundaries");
  await expect(page.getByText(id.grApprove, { exact: true })).toBeEnabled();
  await page.getByText(id.grReject, { exact: true }).click();
  await page.getByText(id.grConfirm, { exact: true }).click();
  await expect(page.getByText(id.grRefused)).toBeVisible();
  await page.locator(".gr-history summary").click();
  await expect(page.locator(".gr-history article")).toContainText("check boundaries");
  expect(writes).toEqual([
    {
      kind: "review",
      feature: "estate",
      decision: "approved",
      version: 2,
      revision: 1,
      reason: "checked source",
    },
    {
      kind: "review",
      feature: "block",
      decision: "rejected",
      version: 2,
      revision: 2,
      reason: "check boundaries",
    },
  ]);
  await page.getByRole("combobox", { name: id.fieldProvince, exact: true }).selectOption("11");
  await expect(page.getByText(id.grEmpty)).toBeVisible();
  await expect(page.locator(".gr-detail")).toHaveCount(0);
});

test("submitting a draft never enables self-approval", async ({ page }) => {
  const writes = await review(page, "draft");
  await page.getByText(id.grSubmit).click();
  await expect(page.getByText(id.grIndependent)).toBeVisible();
  await expect(page.locator(".gr-form")).toHaveCount(0);
  expect(writes).toEqual([{ kind: "submit", revision: 1, version: 2, feature: "estate" }]);
});

test("overlap blocks approval but permits a reasoned rejection", async ({ page }) => {
  await review(page, "overlap");
  await page.locator(".gr-grid nav button").last().click();
  await expect(page.locator(".gr-warning")).toContainText("60");
  await page.getByLabel(id.grReason).fill("overlap");
  await expect(page.getByText(id.grApprove, { exact: true })).toBeDisabled();
  await expect(page.getByText(id.grReject, { exact: true })).toBeEnabled();
});

test("stale detector preserves the reason and never reports success", async ({ page }) => {
  await review(page, "stale");
  await page.getByLabel(id.grReason).fill("earlier version");
  await page.getByText(id.grApprove, { exact: true }).click();
  await page.getByText(id.grConfirm, { exact: true }).click();
  await expect(page.getByText(id.gisConflict)).toBeVisible();
  await expect(page.getByLabel(id.grReason)).toHaveValue("earlier version");
  await expect(page.getByText(id.grDone)).toHaveCount(0);
});
