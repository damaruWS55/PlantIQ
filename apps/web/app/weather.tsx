"use client";

import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowRight, CloudRain, Download, RefreshCw, X } from "lucide-react";
import { api, downloadZip, message } from "./api";
import { provinces } from "./field-data";

type Day = { date: string; rain: number | null; temp: number | null };
type Run = {
  at: string;
  ok: boolean;
  stage: string;
  attempts: string[];
  accepted?: number;
  rejected?: number;
  missing?: number;
  durations: Record<string, number>;
};
type Snapshot = {
  days: Day[];
  latest: Day;
  version: string;
  through: string;
  start: string;
  fetched: string;
  revision?: string;
  sources?: string[];
  origin: "reanalysis" | "synthetic";
  runs: Record<string, Run>;
};
type Props = {
  tenant: string;
  province: keyof typeof provinces;
  detail: boolean;
  canExport: boolean;
  onHistory?: () => void;
};
const slots = ["morning", "evening", "manual"] as const;
const options = ["7", "30", "3m", "6m", "12m", "custom"] as const;
type Period = (typeof options)[number];
function periodStart(end: string, period: Period) {
  const d = new Date(end + "T00:00Z");
  if (period === "custom") return end;
  if (period.endsWith("m")) {
    const target = d.getUTCMonth() - parseInt(period);
    const last = new Date(Date.UTC(d.getUTCFullYear(), target + 1, 0)).getUTCDate();
    d.setUTCMonth(target, Math.min(last, d.getUTCDate()) + 1);
  } else d.setUTCDate(d.getUTCDate() - parseInt(period) + 1);
  return d.toISOString().slice(0, 10);
}

function useDisplay() {
  const fmt = useFormatter(),
    t = useTranslations();
  const date = (day: string) =>
    fmt.dateTime(new Date(day + "T00:00Z"), { dateStyle: "medium", timeZone: "UTC" });
  const time = (stamp: string) =>
    fmt.dateTime(new Date(stamp), {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Jakarta",
    });
  const value = (n: number | null, unit: "rain" | "temp") =>
    n === null
      ? t("wxMissing")
      : t(unit === "rain" ? "wxMm" : "wxC", { value: fmt.number(n, { maximumFractionDigits: 2 }) });
  return { date, time, value };
}

export default function Weather({ tenant, province, detail, onHistory, canExport }: Props) {
  const t = useTranslations();
  const { date, value } = useDisplay();
  const [result, setResult] = useState<Snapshot>();
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const base = "tenants/" + tenant + "/";
  const query = "?province=" + province;
  useEffect(() => {
    let active = true;
    api<Snapshot>(base + (detail ? "weatherData" : "weatherSummary") + query)
      .then((data) => {
        if (active) setResult(data);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [base, detail, query, refresh]);
  const reload = () => {
    setError(false);
    setResult(undefined);
    setRefresh((v) => v + 1);
  };
  const data = result;
  const day = data?.latest;
  return (
    <section className={detail ? "wx-data" : "field-section wx-card"}>
      <div className="field-section-heading">
        <h2>
          <CloudRain size={19} aria-hidden /> {t("weather")} · {provinces[province]}
        </h2>
        {detail || error ? (
          <button type="button" className="field-row-link" onClick={reload}>
            <RefreshCw size={16} />
            {t("reload")}
          </button>
        ) : (
          onHistory && (
            <button type="button" className="field-row-link" onClick={onHistory}>
              {t("wxHistory")}
              <ArrowRight size={16} />
            </button>
          )
        )}
      </div>
      {error ? (
        <p role="alert">{t("fieldLoadError")}</p>
      ) : !data ? (
        <p role="status">{t("loading")}</p>
      ) : !day ? (
        <p className="field-empty">{t("wxEmpty")}</p>
      ) : (
        <>
          <p className="wx-source">
            {data.origin === "synthetic" ? t("wxSim") : (
              <a href="https://power.larc.nasa.gov/docs/referencing/" target="_blank" rel="noreferrer">
                {t("wxNasa")}
              </a>
            )} · {date(day.date)} · {t("wxUtc")}
          </p>
          {!detail && (
            <div className="wx-current">
              <strong>{value(day.rain, "rain")}</strong>
              <strong>{value(day.temp, "temp")}</strong>
            </div>
          )}
          {day.date < data.through && (
            <p className="wx-notice">{t("wxDelayed", { date: date(data.through) })}</p>
          )}
        </>
      )}
      {detail && data && (
        <HistoryPanel data={data} endpoint={base + "weatherExport" + query} canExport={canExport} />
      )}
    </section>
  );
}

function HistoryPanel({
  data,
  endpoint,
  canExport,
}: {
  data: Snapshot;
  endpoint: string;
  canExport: boolean;
}) {
  const t = useTranslations(),
    fmt = useFormatter();
  const { date, time } = useDisplay();
  const [period, setPeriod] = useState<Period>("30");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const [slot, setSlot] = useState<(typeof slots)[number]>("manual");
  const run = data.runs?.[slot];
  const end = period === "custom" ? to : data.through;
  const start = period === "custom" ? from : data.days ? periodStart(end, period) : "";
  const valid = data.days && start >= data.start && start <= end && end <= data.through;
  const rows = valid ? data.days.filter((row) => row.date >= start && row.date <= end) : [];
  const gaps = rows.filter((d) => d.rain === null || d.temp === null);
  async function download() {
    setBusy(true);
    setFailure("");
    try {
      const args = new URLSearchParams({ start, end, version: data.version });
      await downloadZip(endpoint + "&" + args, "plantiq-" + start + "-" + end + ".zip");
    } catch (e) {
      setFailure(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="wx-status">
        {slots.map((name) => {
          const attempt = data.runs?.[name];
          if (name === "manual" && !attempt) return null;
          return (
            <button
              type="button"
              key={name}
              disabled={!attempt}
              onClick={() => {
                setSlot(name);
                dialog.current?.showModal();
              }}
            >
              <span>{t("wx" + name)}</span>
              <strong className={attempt?.ok ? "wx-ok" : attempt ? "wx-bad" : ""}>
                {t(!attempt ? "wxNone" : attempt.ok ? "wxSuccess" : "wxFailure")}
              </strong>
              {attempt && <small>{time(attempt.at)}</small>}
            </button>
          );
        })}
        {valid && (
          <div>
            <span>{t("wxGaps")}</span>
            <strong>
              {fmt.number(gaps.length)} / {fmt.number(rows.length)}
            </strong>
            <small>{t("wxDays")}</small>
          </div>
        )}
      </div>
      <dialog className="wx-dialog" ref={dialog} aria-labelledby="wx-slot">
        <div className="field-section-heading">
          <h2 id="wx-slot">{t("wx" + slot)}</h2>
          <button
            type="button"
            className="field-action"
            aria-label={t("wxClose")}
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        {run && (
          <>
            <p>
              {time(run.at)} · {t(run.ok ? "wxSuccess" : "wxFailure")}
            </p>
            <p>{t("wxSchedule")}</p>
            <h3>{t("wxAttempts")}</h3>
            <ol>
              {run.attempts.map((a, i) => (
                <li key={i}>
                  {fmt.number(i + 1)} · {t(a === "success" ? "wxSuccess" : "wxNetwork")}
                </li>
              ))}
            </ol>
            <dl>
              {Object.entries(run.durations).map(([key, ms]) => (
                <div key={key}>
                  <dt>{t("wx" + key)}</dt>
                  <dd>
                    {fmt.number(ms)} ms {key === run.stage && !run.ok && t("wxFailure")}
                  </dd>
                </div>
              ))}
            </dl>
            {run.accepted !== undefined && (
              <p>
                {t("wxCounts", {
                  accepted: run.accepted,
                  rejected: run.rejected ?? 0,
                  missing: run.missing ?? 0,
                })}
              </p>
            )}
            {valid && (
              <>
                <h3>{t("wxGaps")}</h3>
                <p>{gaps.map((d) => date(d.date)).join(" · ") || fmt.number(0)}</p>
              </>
            )}
          </>
        )}
      </dialog>
      {data.days && (
        <>
          <div className="wx-toolbar">
            <label>
              {t("wxRange")}
              <select
                value={period}
                onChange={(e) => {
                  setFrom(start);
                  setTo(end);
                  setPeriod(e.target.value as Period);
                }}
              >
                {options.map((n) => (
                  <option key={n} value={n}>
                    {n === "custom"
                      ? t("wxCustom")
                      : t(n.endsWith("m") ? "wxMonths" : "wxDayCount", { count: parseInt(n) })}
                  </option>
                ))}
              </select>
            </label>
            {period === "custom" && (
              <>
                <label>
                  {t("fieldFrom")}
                  <input
                    type="date"
                    min={data.start}
                    max={data.through}
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                <label>
                  {t("fieldTo")}
                  <input
                    type="date"
                    min={data.start}
                    max={data.through}
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </label>
              </>
            )}
            {canExport && (
              <button
                type="button"
                className="field-primary"
                disabled={!valid || busy}
                onClick={download}
              >
                <Download size={17} />
                {t("weatherExport")}
              </button>
            )}
          </div>
          {failure && <p role="alert">{t(failure)}</p>}
          {rows.length ? (
            <Charts key={start + end} rows={rows} />
          ) : (
            <p role="alert">{t("fieldDateError")}</p>
          )}
          {gaps.length > 0 && (
            <details className="wx-gaps">
              <summary>
                {t("wxGaps")} ({fmt.number(gaps.length)})
              </summary>
              {gaps.map((row) => (
                <p key={row.date}>
                  {date(row.date)} ·{" "}
                  {[row.rain === null && t("wxRain"), row.temp === null && t("wxTemp")]
                    .filter(Boolean)
                    .join(" / ")}
                </p>
              ))}
            </details>
          )}
          <p className="wx-source">
            {t("wxRetrieved")} {time(data.fetched)} · {data.version.slice(0, 12)}
            {data.origin === "reanalysis" && data.revision && (
              <> · NASA Langley POWER Daily {data.revision} · {data.sources?.join(", ")}</>
            )}
          </p>
        </>
      )}
    </>
  );
}

function Charts({ rows }: { rows: Day[] }) {
  const t = useTranslations(),
    fmt = useFormatter();
  const { date, value } = useDisplay();
  const [index, setIndex] = useState(
    Math.max(
      0,
      rows.findLastIndex((d) => d.rain !== null && d.temp !== null),
    ),
  );
  const day = rows[index];
  const x = (i: number) => ((i + 0.5) * 1000) / rows.length;
  return (
    <section className="wx-charts">
      <div className="wx-readout" aria-live="polite">
        <strong>{date(day.date)}</strong>
        <span>
          {t("wxRain")} <b key={day.date}>{value(day.rain, "rain")}</b>
        </span>
        <span>
          {t("wxTemp")} <b key={day.date}>{value(day.temp, "temp")}</b>
        </span>
      </div>
      {(["rain", "temp"] as const).map((field) => {
        const rain = field === "rain";
        const nums = rows.map((r) => r[field]).filter((v): v is number => v !== null);
        const low = rain || !nums.length ? 0 : Math.floor(Math.min(...nums)) - 1;
        const high = Math.max(low + 1, Math.ceil(Math.max(...nums)));
        const y = (v: number) => 105 - (100 * (v - low)) / (high - low);
        const coord = (i: number) => x(i) + "," + y(rows[i][field]!);
        const path = rows
          .map((r, i) =>
            r[field] === null
              ? ""
              : rain
                ? "M" + x(i) + ",105L" + coord(i)
                : (i && rows[i - 1].temp !== null ? "L" : "M") + coord(i),
          )
          .join("");
        return (
          <div key={field} className={"wx-plot wx-" + field}>
            <h3>
              {t(rain ? "wxRain" : "wxTemp")} · {t(rain ? "wxRainUnit" : "wxTempUnit")}
            </h3>
            <div className="wx-graph">
              <div className="wx-scale">
                {[high, (low + high) / 2, low].map((n) => (
                  <span key={n}>{fmt.number(n)}</span>
                ))}
              </div>
              <div className="wx-surface">
                <svg viewBox="0 0 1000 110" preserveAspectRatio="none" aria-hidden>
                  {[5, 55, 105].map((n) => (
                    <path key={n} d={"M0 " + n + " H1000"} stroke="var(--line)" />
                  ))}
                  <path
                    d={path}
                    stroke="currentColor"
                    fill="none"
                    strokeWidth={rain ? Math.min(24, 720 / rows.length) : 2}
                    vectorEffect={rain ? "none" : "non-scaling-stroke"}
                  />
                  <path
                    d={"M" + x(index) + " 0V110"}
                    stroke="var(--ink)"
                    strokeDasharray="4 4"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                {day[field] !== null && (
                  <i style={{ left: x(index) / 10 + "%", top: y(day[field]) / 1.1 + "%" }} />
                )}
                <input
                  type="range"
                  min="0"
                  max={rows.length - 1}
                  value={index}
                  aria-label={t(rain ? "wxRain" : "wxTemp")}
                  aria-valuetext={date(day.date) + " " + value(day[field], field)}
                  onChange={(e) => setIndex(Number(e.target.value))}
                  onPointerDown={(e) => {
                    const box = e.currentTarget.getBoundingClientRect();
                    setIndex(
                      Math.max(
                        0,
                        Math.min(
                          rows.length - 1,
                          Math.floor(((e.clientX - box.left) * rows.length) / box.width),
                        ),
                      ),
                    );
                  }}
                />
              </div>
            </div>
          </div>
        );
      })}
      <div className="wx-axis">
        <span>{date(rows[0].date)}</span>
        <span>{date(rows.at(-1)!.date)}</span>
      </div>
    </section>
  );
}
