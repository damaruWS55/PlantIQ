"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  ArrowUpRight,
  CloudRain,
  Download,
  History,
  Plus,
  Sprout,
  TriangleAlert,
  X,
} from "lucide-react";
import { api, downloadZip, message } from "./api";
import Required from "./required";
import { provinces } from "./field-data";

type Province = keyof typeof provinces;
type Site = { id: string; code: string; province: Province };
type Sample = { id: number; source: string; value: string };
type Group = {
  attribute: string;
  observed: string;
  revision: number;
  samples: Sample[];
  reference: string | null;
  pending: boolean;
  canReview: boolean;
  chosen: number | null;
};
type Review = {
  attribute: string;
  observed: string;
  revision: number;
  chosen: number;
  reason: string;
  at: string;
  reviewer: string;
};
type Profile = Site & {
  version: string;
  weatherPoint: Province;
  groups: Group[];
  history: Review[];
  units: Record<string, string | null>;
};
type Page = {
  sites: Site[];
  points: Province[];
  profile: Profile | null;
  paused: boolean;
  exportReady: boolean;
};
type Props = {
  tenant: string;
  province: string;
  csrf: string;
  permissions: string[];
  onWeather: (code: string) => void;
};
type Editor = "create" | "add" | Group;
const choices: Record<string, string[]> = {
  cover: ["mixedCover", "cultivated", "forest"],
  soil_type: ["loam", "clay", "sand"],
  drainage: ["poor", "moderate", "good"],
};

export default function Sites({ tenant, province, csrf, permissions, onWeather }: Props) {
  const t = useTranslations(),
    fmt = useFormatter();
  const path = "tenants/" + tenant + "/sites";
  const [page, setPage] = useState<Page>();
  const [selection, select] = useState({ id: "" });
  const [failure, fail] = useState("");
  const [editor, edit] = useState<Editor>();
  const [attribute, attributeSet] = useState("soil_ph");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const profile = page?.profile;
  const write = permissions.includes("siteWrite") && !page?.paused;
  const options = page?.points.filter((p) => !province || province === p) ?? [];
  const date = (s: string) =>
    fmt.dateTime(new Date(s + "T00:00Z"), { dateStyle: "medium", timeZone: "UTC" });
  const label = (key: string) => t("site_" + key);
  function value(key: string, raw: string) {
    if (choices[key]) return t(raw);
    const unit = profile?.units[key];
    const n = Number(raw);
    if (unit === "%") return fmt.number(n / 100, { style: "percent", maximumFractionDigits: 4 });
    return fmt.number(n, { maximumFractionDigits: 4 }) + (unit === "m" ? " m" : "");
  }
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ province, site: selection.id });
    api<Page>(path + "?" + params)
      .then((result) => {
        if (active) setPage(result);
      })
      .catch((e) => {
        if (active) fail(message(e));
      });
    return () => {
      active = false;
    };
  }, [path, province, selection]);
  function load(id: string) {
    fail("");
    setPage(undefined);
    select({ id });
  }
  function open(next: Editor) {
    fail("");
    attributeSet("soil_ph");
    edit(next);
    dialog.current?.showModal();
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const command =
      editor === "create"
        ? { kind: "create", ...fields }
        : editor === "add"
          ? { kind: "add", site: profile?.id, attribute, ...fields }
          : { kind: "review", site: profile?.id, revision: editor?.revision, ...fields };
    setBusy(true);
    fail("");
    try {
      const result = await api<{ id: string }>(path, command, csrf);
      dialog.current?.close();
      load(result.id);
    } catch (e) {
      fail(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (!page)
    return failure ? (
      <div className="field-empty">
        <p role="alert">{t(failure)}</p>
        <button className="field-action" onClick={() => load("")}>
          {t("retry")}
        </button>
      </div>
    ) : (
      <p role="status">{t("loading")}</p>
    );
  const review = typeof editor === "object" ? editor : undefined;
  const editorTitle = review ? "siteReview" : editor === "add" ? "siteAdd" : "siteCreate";
  const conflict = profile?.groups.filter((g) => g.pending) ?? [];
  return (
    <section className="sites-layout">
      <aside className="sites-index">
        <div className="sites-line">
          <h2>{t("siteList", { count: page.sites.length })}</h2>
          {write && !!options.length && (
            <button className="field-row-link" onClick={() => open("create")}>
              <Plus aria-hidden size={16} />
              {t("siteNew")}
            </button>
          )}
        </div>
        {page.sites.length > 0 && (
          <>
            <select
              className="sites-mobile"
              aria-label={t("sites")}
              value={profile?.id}
              onChange={(e) => load(e.target.value)}
            >
              {page.sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} · {provinces[s.province]}
                </option>
              ))}
            </select>
            <div className="sites-list">
              {page.sites.map((s) => (
                <button
                  key={s.id}
                  aria-current={s.id === profile?.id ? "true" : undefined}
                  onClick={() => load(s.id)}
                >
                  <Sprout size={19} aria-hidden />
                  <span>
                    {s.code}
                    <small>{provinces[s.province]}</small>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </aside>
      {!profile ? (
        <p className="field-empty">{t("fieldNoProvince")}</p>
      ) : (
        <article className="sites-profile">
          <div className="sites-line">
            <div>
              <h2>{profile.code}</h2>
              <div className="sites-point">
                <CloudRain size={17} aria-hidden />
                {t("sitePoint", { name: provinces[profile.weatherPoint] })}
                {permissions.includes("weatherData") && (
                  <button
                    className="field-row-link"
                    onClick={() => onWeather(profile.weatherPoint)}
                  >
                    {t("weatherData")}
                    <ArrowUpRight size={15} />
                  </button>
                )}
              </div>
            </div>
            <div className="sites-actions">
              {permissions.includes("siteExport") && page.exportReady && (
                <button
                  className="field-action"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    fail("");
                    try {
                      await downloadZip(
                        "tenants/" +
                          tenant +
                          "/siteExport?site=" +
                          profile.id +
                          "&version=" +
                          profile.version,
                        profile.code + ".zip",
                      );
                    } catch (e) {
                      fail(message(e));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Download size={16} />
                  {t("siteExport")}
                </button>
              )}
              {write && (
                <button className="sites-primary" onClick={() => open("add")}>
                  <Plus size={17} />
                  {t("siteAdd")}
                </button>
              )}
            </div>
          </div>
          {page.paused && <p role="status">{t("sitePaused")}</p>}
          {!editor && failure && (
            <p role="alert">
              {t(failure)}{" "}
              <button className="field-row-link" onClick={() => load(profile.id)}>
                {t("reload")}
              </button>
            </p>
          )}
          {conflict.map((g) => (
            <div className="sites-line sites-warning" key={g.revision}>
              <div>
                <strong>
                  <TriangleAlert aria-hidden size={17} />
                  {label(g.attribute)} · {t("sitePending")}
                </strong>
                <p>
                  {date(g.observed)} ·{" "}
                  {g.samples
                    .map((s) => s.source + " (" + value(g.attribute, s.value) + ")")
                    .join(" · ")}
                </p>
                {(!g.canReview || !write) && <p>{t("siteWaiting")}</p>}
              </div>
              {write && g.canReview && (
                <button className="field-action" onClick={() => open(g)}>
                  {t("siteReview")}
                </button>
              )}
            </div>
          ))}
          <div className="sites-table">
            <div className="sites-row sites-heading">
              {["siteAttribute", "siteReference", "siteObserved", "siteEvidence"].map((k) => (
                <span key={k}>{t(k)}</span>
              ))}
            </div>
            {Object.keys(profile.units).map((key) => {
              const groups = profile.groups.filter((g) => g.attribute === key);
              if (!groups.length)
                return (
                  <div className="sites-row" key={key}>
                    <span>{label(key)}</span>
                    <small className="sites-na">
                      {t(key.endsWith("_distance_m") ? "siteGIS" : "siteEmpty")}
                    </small>
                  </div>
                );
              return groups.map((g) => (
                <div className="sites-row" key={g.revision}>
                  <span>{label(key)}</span>
                  <strong className={g.pending ? "sites-pending" : ""}>
                    {g.reference === null ? t("sitePending") : value(key, g.reference)}
                  </strong>
                  <small>{date(g.observed)}</small>
                  <div>
                    {g.samples.map((s) => (
                      <small key={s.id}>
                        {s.source} · {value(key, s.value)}
                        {g.chosen === s.id && " ✓"}
                      </small>
                    ))}
                  </div>
                </div>
              ));
            })}
          </div>
          <details className="sites-log">
            <summary>
              <History size={17} aria-hidden />
              {t("siteLog", { count: profile.history.length })}
            </summary>
            {!profile.history.length && <p>{t("siteNoHistory")}</p>}
            {profile.history.map((h) => {
              const sample = profile.groups
                .flatMap((g) => g.samples)
                .find((s) => s.id === h.chosen);
              return (
                <div key={h.revision}>
                  <strong>
                    {label(h.attribute)} · {date(h.observed)} · {sample?.source}{" "}
                    {sample && value(h.attribute, sample.value)}
                  </strong>
                  <p>{h.reason}</p>
                  <small>
                    {fmt.dateTime(new Date(h.at), {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Asia/Jakarta",
                    })}{" "}
                    · {t("siteReviewer")} {h.reviewer}
                  </small>
                </div>
              );
            })}
          </details>
        </article>
      )}
      <dialog
        className="sites-dialog"
        aria-labelledby="sites-dialog-label"
        ref={dialog}
        onClose={() => {
          edit(undefined);
          fail("");
        }}
        onCancel={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        {editor && (
          <form onSubmit={submit}>
            <div className="sites-line">
              <h2 id="sites-dialog-label">{t(editorTitle)}</h2>
              <button
                type="button"
                className="field-action"
                aria-label={t("fieldCancel")}
                disabled={busy}
                onClick={() => dialog.current?.close()}
              >
                <X size={18} />
              </button>
            </div>
            <small>{t("siteDemoOnly")}</small>
            {editor === "create" ? (
              <>
                <label>
                  <Required>{t("siteCode")}</Required>
                  <input
                    name="code"
                    required
                    minLength={2}
                    maxLength={32}
                    pattern="[A-Z0-9]([A-Z0-9]|-){1,31}"
                  />
                </label>
                <label>
                  <Required>{t("fieldProvince")}</Required>
                  <select name="province" required>
                    {options.map((p) => (
                      <option key={p} value={p}>
                        {provinces[p]}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : editor === "add" ? (
              <>
                <label>
                  {t("siteAttribute")}
                  <select value={attribute} onChange={(e) => attributeSet(e.target.value)}>
                    {Object.keys(profile?.units ?? {}).map((k) => (
                      <option key={k} value={k}>
                        {label(k)}
                      </option>
                    ))}
                  </select>
                </label>
                <label key={attribute}>
                  <Required>{t("siteValue")} {profile?.units[attribute]}</Required>
                  {choices[attribute] ? (
                    <select name="value" required>
                      {choices[attribute].map((k) => (
                        <option key={k} value={k}>
                          {t(k)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      name="value"
                      type="number"
                      required
                      step="0.0001"
                      min={attribute === "elevation_m" ? undefined : 0}
                      max={attribute === "soil_ph" ? 14 : undefined}
                    />
                  )}
                </label>
                <label>
                  <Required>{t("siteObserved")}</Required>
                  <input
                    type="date"
                    name="observed"
                    required
                    max={new Date().toISOString().slice(0, 10)}
                  />
                </label>
                <label>
                  <Required>{t("siteSource")}</Required>
                  <input name="source" required maxLength={120} />
                </label>
              </>
            ) : (
              review && (
                <>
                  <label>
                    <Required>{label(review.attribute)} · {date(review.observed)}</Required>
                    <select name="chosen" required defaultValue="">
                      <option value="" disabled>
                        {t("siteChoose")}
                      </option>
                      {review.samples.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.source} · {value(review.attribute, s.value)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <Required>{t("siteReason")}</Required>
                    <textarea name="reason" required maxLength={500} />
                  </label>
                </>
              )
            )}
            {failure && <p role="alert">{t(failure)}</p>}
            <button type="submit" className="sites-primary" disabled={busy}>
              {t(review ? "siteConfirm" : "siteSave")}
            </button>
          </form>
        )}
      </dialog>
    </section>
  );
}
