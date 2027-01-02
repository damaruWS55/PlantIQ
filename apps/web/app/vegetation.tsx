"use client";

import { useEffect, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type Map from "ol/Map";
import ImageLayer from "ol/layer/Image";
import ImageStatic from "ol/source/ImageStatic";
import { api, message } from "./api";

const palette = {
  NDVI: ["#904d37", "#dc9e50", "#ffefab", "#7cc85a", "#116446"],
  EVI: ["#88503c", "#dd9865", "#ffedbb", "#99d461", "#09604f"],
  NDMI: ["#a64d30", "#dfa459", "#f9f5c2", "#46c3ba", "#126581"],
  NDWI: ["#75593a", "#d8ac67", "#f9f0bb", "#54beef", "#173c9c"],
};
type Index = keyof typeof palette;
const indices = Object.keys(palette) as Index[];
type Scene = {
  scene: string;
  captured: string;
  platform: string;
  source: string;
  coverage: number;
  resolution: number;
  means: Record<Index, number> | null;
};
type Raster = {
  width: number;
  height: number;
  extent: number[];
  quality: string;
} & Partial<Record<Index, string>>;
type Series = {
  provisional: boolean;
  origin: string;
  status: string;
  checked: string | null;
  observations: Scene[];
  images: Record<string, Raster>;
};
const meters: Record<string, string> = {
  unknown: "satUnknown",
  warning: "satWarning",
  limit: "satLimit",
  failed: "satFailed",
};

function paint(image: Raster, key: Index | "quality") {
  const { width, height, extent } = image;
  if (!image[key] || width * height > 65536 || extent.length !== 4) return;
  const data = atob(image[key]);
  if (data.length !== width * height) return;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const colors = key === "quality" ? ["#0e9168", "#898692"] : palette[key];
  for (let i = 0; i < data.length; i++) {
    const code = data.charCodeAt(i);
    if (!code) continue;
    ctx.fillStyle = colors[key === "quality" ? code - 1 : Math.floor((code - 1) / 51)];
    ctx.fillRect(i % width, Math.floor(i / width), 1, 1);
  }
  return new ImageLayer({
    opacity: 0.91,
    source: new ImageStatic({ url: canvas.toDataURL(), imageExtent: extent, interpolate: false }),
  });
}

function Trend({ rows, metric }: { rows: Scene[]; metric: Index }) {
  const t = useTranslations();
  const fmt = useFormatter();
  const values = rows.filter((r) => r.means).reverse();
  if (!values.length) return null;
  const stamps = values.map((r) => Date.parse(r.captured));
  const low = Math.min(-1, ...values.map((r) => r.means![metric]));
  const high = Math.max(1, ...values.map((r) => r.means![metric]));
  const last: Record<string, number> = {};
  const points = values.map((r, i) => {
    const value = r.means![metric];
    const previous = last[r.source];
    last[r.source] = value;
    return {
      r,
      value,
      delta: previous === undefined ? null : value - previous,
      x: 10 + (280 * (stamps[i] - stamps[0])) / Math.max(1, Math.max(...stamps) - stamps[0]),
      y: 8 + (78 * (high - value)) / (high - low),
    };
  });
  const number = (n: number) => fmt.number(n, { maximumFractionDigits: 4 });
  return (
    <details className="sat-history">
      <summary>{t("satTrend", { metric })}</summary>
      <svg viewBox="0 0 300 96" aria-hidden="true">
        {[8, 47, 86].map((y) => (
          <path key={y} d={`M5 ${y}H295`} stroke="var(--line)" />
        ))}
        {["sentinel-2-l2a", "landsat-c2-l2"].map((source, i) => {
          const series = points.filter((p) => p.r.source === source);
          const color = i ? "var(--chart)" : "var(--pine)";
          return (
            <g key={source} fill={color}>
              <polyline
                stroke={color}
                fill="none"
                strokeWidth="1.5"
                points={series.map(({ x, y }) => x + "," + y).join(" ")}
              />
              {series.map(({ x, y, r }) =>
                i ? (
                  <rect key={r.scene} x={x - 3} y={y - 3} width="6" height="6" />
                ) : (
                  <circle key={r.scene} cx={x} cy={y} r="3" />
                ),
              )}
            </g>
          );
        })}
      </svg>
      <p>{t("satKey")}</p>
      <div className="sat-list">
        {points.reverse().map(({ r, value, delta }) => (
          <div key={r.scene}>
            <span>
              {fmt.dateTime(new Date(r.captured), { dateStyle: "medium", timeZone: "UTC" })} ·{" "}
              {r.platform}
            </span>
            <b>{number(value)}</b>
            <span>{delta === null ? "—" : t("satDelta", { value: number(delta) })}</span>
          </div>
        ))}
      </div>
    </details>
  );
}

export default function Vegetation({
  path,
  block,
  revision,
  getMap,
}: {
  path: string;
  block: string;
  revision: number;
  getMap: () => Map | undefined;
}) {
  const t = useTranslations();
  const fmt = useFormatter();
  const [open, setOpen] = useState(false);
  const [series, setSeries] = useState<Series>();
  const [error, setError] = useState("");
  const [metric, setMetric] = useState<Index>("NDVI");
  const [latest, setLatest] = useState(false);
  const [map, setMap] = useState<Map>();
  useEffect(() => {
    if (!open || series) return;
    const c = new AbortController();
    api<Series>(
      path + "/imagery?" + new URLSearchParams({ block, revision: String(revision) }),
      undefined,
      undefined,
      c.signal,
    )
      .then((data) => {
        if (!c.signal.aborted) setSeries(data);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(message(e));
      });
    return () => c.abort();
  }, [open, path, revision, block, series]);
  const newest = series?.observations[0];
  const best = series?.observations.find((r) => r.means);
  const chosen = latest || !best ? newest : best;
  const image = chosen && series?.images[chosen.scene];
  const quality = latest || !best;
  useEffect(() => {
    if (!map || !open || !image) return;
    const layer = paint(image, quality ? "quality" : metric);
    if (!layer) return;
    map.getLayers().insertAt(1, layer);
    return () => {
      map.removeLayer(layer);
      layer.dispose();
    };
  }, [open, image, map, metric, quality]);
  const date = (s: string) => fmt.dateTime(new Date(s), { dateStyle: "medium", timeZone: "UTC" });
  const coverage = (n: number) =>
    fmt.number(n < 0.8 ? Math.min(n, 0.7999) : n, { style: "percent", maximumFractionDigits: 2 });
  return (
    <section className="sat">
      <button
        className="sat-open"
        aria-expanded={open}
        onClick={() => {
          setError("");
          setMap(getMap());
          setOpen(!open);
        }}
      >
        {t("satTitle")}
        <span aria-hidden>{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="sat-body">
          {!series && <p role="status">{t(error || "loading")}</p>}
          {series && (
            <>
              {(series.provisional || series.origin === "synthetic") && (
                <p className="sat-note">{t(series.provisional ? "satPreview" : "satMixed")}</p>
              )}
              {meters[series.status] && <p>{t(meters[series.status])}</p>}
              {series.checked && (
                <small>
                  {t("satChecked", {
                    date: fmt.dateTime(new Date(series.checked), {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Asia/Jakarta",
                    }),
                  })}
                </small>
              )}
              {!newest && <p>{t("gisImagery")}</p>}
              {newest && chosen && (
                <>
                  <p>
                    {t("satNewest", {
                      date: date(newest.captured),
                      clear: coverage(newest.coverage),
                    })}
                  </p>
                  {!best && <p>{t("satInsufficient")}</p>}
                  <b>
                    {chosen.platform} · {date(chosen.captured)} ·{" "}
                    {t("satGrid", { meters: chosen.resolution })}
                  </b>
                  <small>{t("satCoverage", { clear: coverage(chosen.coverage) })}</small>
                  {best && best !== newest && (
                    <button onClick={() => setLatest(!latest)}>
                      {t(latest ? "satReturn" : "satInspect")}
                    </button>
                  )}
                  {quality ? (
                    <p>{t("satQuality")}</p>
                  ) : (
                    <>
                      <div className="sat-tabs">
                        {indices.map((key) => (
                          <button
                            key={key}
                            aria-pressed={metric === key}
                            onClick={() => setMetric(key)}
                          >
                            {key}
                            <b>{fmt.number(best!.means![key], { maximumFractionDigits: 4 })}</b>
                          </button>
                        ))}
                      </div>
                      <p>{t("sat" + metric)}</p>
                      <div className="sat-scale" aria-hidden>
                        {palette[metric].map((color) => (
                          <i key={color} style={{ background: color }} />
                        ))}
                      </div>
                      <div className="sat-labels">
                        {[-1, 0, 1].map((n) => (
                          <span key={n}>{fmt.number(n)}</span>
                        ))}
                      </div>
                      <small>{t("satScale")}</small>
                      <Trend rows={series.observations} metric={metric} />
                    </>
                  )}
                  {!image && <p>{t("satNoMap")}</p>}
                  <small>
                    {t(chosen.resolution === 10 ? "satCopernicus" : "satUSGS")} · {chosen.scene}
                  </small>
                </>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
