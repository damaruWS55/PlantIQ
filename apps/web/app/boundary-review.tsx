"use client";

import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Check, Minus, Plus, RefreshCw, X } from "lucide-react";
import Map from "ol/Map";
import View from "ol/View";
import GeoJSON from "ol/format/GeoJSON";
import TileLayer from "ol/layer/Tile";
import VectorLayer from "ol/layer/Vector";
import OSM from "ol/source/OSM";
import VectorSource from "ol/source/Vector";
import { Fill, Stroke, Style, Text } from "ol/style";
import ScaleLine from "ol/control/ScaleLine";
import "ol/ol.css";
import { api, message } from "./api";
import Required from "./required";
import Vegetation from "./vegetation";
import type { Boundary } from "./boundary-view";
import { provinces } from "./field-data";

const states = {
  draft: "grDraft",
  submitted: "grPending",
  approved: "grApproved",
  rejected: "grRejected",
} as const;
const origins = { synthetic: "fieldDemo", public: "gisPublic", survey: "gisSurvey" } as const;
type Position = {
  id: string;
  geometry: object;
  properties: Boundary & {
    state: keyof typeof states;
    version: number;
    revision: number;
    estate: string | null;
    reason: string | null;
    parentReady: boolean;
    hasEarlier?: boolean;
    canReview: boolean;
    editedAt: string;
    submittedAt: string | null;
    reviewedAt: string | null;
    submittedBy: string | null;
    reviewedBy: string | null;
  };
};
type Intersection = {
  geometry: object;
  properties: { areaM2: number; revision: number; neighbor: string };
};
type Props = { tenant: string; province: string; csrf: string; canWrite: boolean };

async function readAll<T>(
  path: string,
  params: URLSearchParams,
  signal: AbortSignal,
): Promise<T[]> {
  const overlaps = params.get("view") === "overlaps";
  const result: T[] = [];
  params.set("limit", "20");
  const seen = new Set<string>();
  for (;;) {
    const page = await api<{
      type: string;
      features: T[];
      nextBefore?: number;
      nextNeighbor?: string;
    }>(path + "?" + params, undefined, undefined, signal);
    if (page.type !== "FeatureCollection" || !Array.isArray(page.features)) throw new Error();
    result.push(...page.features);
    const next = overlaps ? page.nextNeighbor : page.nextBefore;
    if (next == null) return result;
    if (seen.has(String(next))) throw new Error();
    seen.add(String(next));
    params.set(overlaps ? "afterNeighbor" : "before", String(next));
  }
}

function Preview({
  path,
  row,
  siblings,
  overlaps,
  previous,
}: {
  path: string;
  row: Position;
  siblings: Position[];
  overlaps: Intersection[];
  previous?: Position;
}) {
  const t = useTranslations();
  const target = useRef<HTMLDivElement>(null);
  const view = useRef<View | null>(null);
  const previewMap = useRef<Map | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const format = new GeoJSON({ featureProjection: "EPSG:3857" });
    const source = new VectorSource({ wrapX: false });
    function add(
      item: Position | Intersection,
      color: string,
      fill: string,
      zIndex: number,
      dash = false,
      code = "",
    ) {
      const feature = format.readFeature({
        type: "Feature",
        geometry: item.geometry,
        properties: {},
      }) as import("ol/Feature").default;
      const lineDash = dash ? [8, 5] : undefined;
      feature.setStyle([
        new Style({ zIndex, stroke: new Stroke({ color: "#fff", width: 5, lineDash }) }),
        new Style({
          zIndex,
          stroke: new Stroke({ color, width: 3, lineDash }),
          fill: new Fill({ color: fill }),
          text: code
            ? new Text({
                text: code,
                overflow: true,
                font: "bold 13px sans-serif",
                stroke: new Stroke({ color: "#fff", width: 4 }),
                fill: new Fill({ color: "#123528" }),
              })
            : undefined,
        }),
      ]);
      source.addFeature(feature);
      return feature;
    }
    for (const item of siblings) {
      if (item.id === row.id) continue;
      const estate = item.properties.featureType === "estate";
      add(
        item,
        estate ? "#12543d" : "#22659c",
        "transparent",
        1,
        item.properties.state !== "approved",
        estate ? "" : item.properties.code,
      );
    }
    if (previous) add(previous, "#22659c", "#22659c1f", 2);
    const selected = add(
      row,
      "#843dc2",
      "#843dc224",
      3,
      row.properties.state !== "approved",
      row.properties.featureType === "block" ? row.properties.code : "",
    );
    for (const item of overlaps) add(item, "#b72028", "#fb44447d", 4);
    const osm = new OSM({ wrapX: false });
    osm.on("tileloaderror", () => setFailed(true));
    const v = new View({ enableRotation: false, maxZoom: 21 });
    view.current = v;
    const map = new Map({
      target: target.current!,
      view: v,
      controls: [new ScaleLine({ minWidth: 48 })],
      layers: [new TileLayer({ source: osm }), new VectorLayer({ source, declutter: true })],
    });
    previewMap.current = map;
    v.fit(selected.getGeometry()!.getExtent(), { padding: [35, 54, 48, 22], maxZoom: 18 });
    return () => {
      view.current = null;
      previewMap.current = null;
      map.dispose();
    };
  }, [row, siblings, overlaps, previous]);
  function zoom(delta: number) {
    const v = view.current;
    if (v) v.setZoom(v.getZoom()! + delta);
  }
  return (
    <>
      <div className="gis-canvas gr-map">
        <div
          className="gis-target"
          ref={target}
          role="region"
          aria-label={t("grPreview")}
          tabIndex={0}
        />
        <div className="gis-controls gis-right">
          <button title={t("mapZoomIn")} onClick={() => zoom(1)}>
            <Plus />
          </button>
          <button title={t("mapZoomOut")} onClick={() => zoom(-1)}>
            <Minus />
          </button>
        </div>
        <a
          className="gis-credit"
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener"
        >
          {t("gisCredit")}
        </a>
      </div>
      {failed && <p role="alert">{t("gisTilesFailed")}</p>}
      <div className="gr-key">
        <span>{t("grSelected")}</span>
        {siblings.length > 1 && <span>{t("grRelated")}</span>}
        {previous && <span>{t("grReference")}</span>}
      </div>
      {row.properties.featureType === "block" &&
        (row.properties.state === "approved" ||
          (row.properties.state === "submitted" && row.properties.origin === "synthetic")) && (
          <Vegetation path={path} block={row.id} revision={row.properties.revision}
            getMap={() => previewMap.current ?? undefined} />
        )}
    </>
  );
}

function Details({
  row,
  rows,
  path,
  csrf,
  canWrite,
  reload,
}: {
  row: Position;
  rows: Position[];
  path: string;
  csrf: string;
  canWrite: boolean;
  reload: (notice: string) => void;
}) {
  const t = useTranslations();
  const fmt = useFormatter();
  const r = row.properties;
  const [info, setInfo] = useState<{
    history: Position[];
    overlaps: Intersection[];
    siblings: Position[];
  } | null>(null);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);
  const confirmation = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (decision) confirmation.current?.showModal();
  }, [decision]);
  const area = (n: number) =>
    t("fieldAreaValue", { area: fmt.number(n / 10000, { maximumFractionDigits: 4 }) });
  const date = (value: string) =>
    fmt.dateTime(new Date(value), {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Jakarta",
    });
  useEffect(() => {
    const c = new AbortController();
    const load = <T,>(view: string) =>
      readAll<T>(path, new URLSearchParams({ view, feature: row.id }), c.signal);
    const active = r.state === "submitted" || r.state === "draft";
    Promise.all([
      r.hasEarlier === false ? Promise.resolve([row]) : load<Position>("history"),
      active && r.estate ? load<Intersection>("overlaps") : Promise.resolve([]),
    ])
      .then(([history, overlaps]) => {
        if (c.signal.aborted) return;
        if (
          history[0]?.properties.revision !== r.revision ||
          history[0].properties.version !== r.version ||
          overlaps.some((item) => item.properties.revision !== r.revision)
        )
          return setError("gisConflict");
        const estate = r.estate ?? row.id;
        const siblings = rows.filter(
          (item) => item.id === estate || item.properties.estate === estate,
        );
        setInfo({ history, overlaps, siblings });
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(message(e));
      });
    return () => c.abort();
  }, [path, r, rows, row]);
  const canReview = canWrite && r.canReview && r.state === "submitted";
  const blocked = !r.parentReady || !!info?.overlaps.length;
  async function send() {
    if (busy || !info) return;
    const target = { feature: row.id, revision: r.revision, version: r.version };
    if (decision && (!canReview || !reason.trim() || (decision === "approved" && blocked))) return;
    if (!decision && (!canWrite || r.state !== "draft")) return;
    setBusy(true);
    setError("");
    try {
      const res = await api<{ state: string }>(
        path,
        decision
          ? { ...target, kind: "review", decision, reason: reason.trim() }
          : { ...target, kind: "submit" },
        csrf,
      );
      if (res.state !== (decision ?? "submitted")) throw new Error();
      reload(decision === "approved" ? "grDone" : decision === "rejected" ? "grRefused" : "grSent");
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }
  const previous = info?.history.slice(1).find((item) => item.properties.state === "approved");
  return (
    <section className="gr-detail" aria-label={t("grPreview")}>
      <div className="gr-heading">
        <h3>{row.properties.code}</h3>
        {r.origin === "synthetic" && <span className="field-demo-note">{t("fieldDemo")}</span>}
      </div>
      <p>
        {provinces[r.province]} · {area(r.areaM2)} · {t(states[r.state])}
      </p>
      {info ? (
        <>
          <Preview
            path={path}
            row={row}
            siblings={info.siblings}
            previous={previous}
            overlaps={info.overlaps}
          />
          <p>
            {t("fieldEvidence")} · {t(origins[r.origin])} · {r.source}
          </p>
          {r.state !== "approved" && r.state !== "rejected" && !r.parentReady && (
            <p className="gr-warning">{t("grParent")}</p>
          )}
          {info.overlaps.map(({ properties: o }) => (
            <p key={o.neighbor} className="gr-warning">
              {t("grOverlap", {
                code: rows.find((item) => item.id === o.neighbor)?.properties.code ?? o.neighbor,
                size: fmt.number(o.areaM2, { maximumFractionDigits: 3 }),
              })}
            </p>
          ))}
          {canWrite && r.state === "draft" && (
            <button className="gr-primary" disabled={busy} onClick={() => void send()}>
              {t("grSubmit")}
            </button>
          )}
          {r.state === "submitted" && !canReview && <p>{t("grIndependent")}</p>}
          {canReview && (
            <div className="gr-form">
              <label>
                <Required>{t("grReason")}</Required>
                <textarea
                  required
                  rows={2}
                  maxLength={500}
                  disabled={busy}
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setDecision(null);
                  }}
                />
              </label>
              {decision ? (
                <dialog className="gr-dialog" ref={confirmation} aria-labelledby="gr-confirm-title"
                  onCancel={(event) => {
                    event.preventDefault();
                    if (!busy) setDecision(null);
                  }}>
                  <strong id="gr-confirm-title">{t("grHeading")} · {r.code}</strong>
                  <p role="status">
                    {t(decision === "approved" ? "grConfirmApprove" : "grConfirmReject", {
                      code: r.code,
                    })}
                  </p>
                  <blockquote>{reason.trim()}</blockquote>
                  {error && <p role="alert">{t(error)}</p>}
                  <div className="gr-buttons">
                    <button disabled={busy} onClick={() => setDecision(null)}>
                      {t("fieldCancel")}
                    </button>
                    <button className="gr-primary" disabled={busy || error === "gisConflict"} onClick={() => void send()}>
                      {t(busy ? "grSaving" : "grConfirm")}
                    </button>
                  </div>
                </dialog>
              ) : (
                <div className="gr-buttons">
                  <button disabled={!reason.trim()} onClick={() => setDecision("rejected")}>
                    <X size={16} />
                    {t("grReject")}
                  </button>
                  <button
                    className="gr-primary"
                    disabled={!reason.trim() || blocked}
                    onClick={() => setDecision("approved")}
                  >
                    <Check size={16} />
                    {t("grApprove")}
                  </button>
                </div>
              )}
            </div>
          )}
          <details className="gr-history">
            <summary>
              {t("grHistory")} ({fmt.number(info.history.length)})
            </summary>
            {info.history.map(({ properties: h }) => (
              <article key={h.revision}>
                <strong>
                  {t("grRevision", { n: h.revision })} · {t(states[h.state])}
                </strong>
                <p>
                  {area(h.areaM2)} · {t(origins[h.origin])} · {h.source}
                </p>
                <p>
                  {t("grEdited")} · {date(h.editedAt)}
                </p>
                {h.submittedAt && (
                  <p>
                    {t("grSubmitted")} · {date(h.submittedAt)} · {h.submittedBy}
                  </p>
                )}
                {h.reviewedAt && (
                  <p>
                    {t("grReviewed")} · {date(h.reviewedAt)} · {h.reviewedBy}
                  </p>
                )}
                {h.reason && <p>{h.reason}</p>}
              </article>
            ))}
          </details>
        </>
      ) : (
        !error && <p role="status">{t("loading")}</p>
      )}
      {error && !decision && <p role="alert">{t(error)}</p>}
    </section>
  );
}

export default function BoundaryReview({ tenant, province, canWrite, csrf }: Props) {
  const t = useTranslations();
  const path = "tenants/" + encodeURIComponent(tenant) + "/gis";
  const [rows, setRows] = useState<Position[] | null>(null);
  const [selected, setSelected] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  function reload(value: string) {
    if (value) document.querySelector(".gr-heading")?.scrollIntoView({block: "nearest"});
    setRows(null);
    setSelected("");
    setNotice(value);
    setError("");
    setAttempt((n) => n + 1);
  }
  useEffect(() => {
    const c = new AbortController();
    const params = new URLSearchParams({ view: "latest" });
    if (province) params.set("province", province);
    readAll<Position>(path, params, c.signal)
      .then((items) => {
        if (c.signal.aborted) return;
        const order = { submitted: 0, draft: 1, rejected: 2, approved: 3 };
        items.sort(
          ({ properties: a }, { properties: b }) =>
            order[a.state] - order[b.state] ||
            Number(!!a.estate) - Number(!!b.estate) ||
            a.code.localeCompare(b.code),
        );
        setRows(items);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(message(e));
      });
    return () => c.abort();
  }, [path, province, attempt]);
  const chosen = rows?.find((row) => row.id === selected) ?? rows?.[0];
  return (
    <div className="gr-page">
      <div className="gr-heading">
        <h2>{t("grHeading")}</h2>
        <button title={t("grRefresh")} onClick={() => reload("")}>
          <RefreshCw size={18} />
        </button>
      </div>
      {notice && (
        <p role="status" className="gr-notice">
          {t(notice)}
        </p>
      )}
      {error ? (
        <p role="alert">{t(error)}</p>
      ) : !rows ? (
        <p role="status">{t("loading")}</p>
      ) : !chosen ? (
        <p role="status">{t("grEmpty")}</p>
      ) : (
        <div className="gr-grid">
          <nav aria-label={t("grTitle")}>
            {rows.map(({ id, properties: r }) => (
              <button key={id} aria-pressed={chosen.id === id} onClick={() => setSelected(id)}>
                <small>
                  {t(r.estate ? "fieldBlock" : "fieldEstate")} · {provinces[r.province]}
                </small>
                <b>{r.code}</b>
                <span>{t(states[r.state])}</span>
                {r.origin === "synthetic" && <small>{t("fieldDemo")}</small>}
              </button>
            ))}
          </nav>
          <Details
            key={chosen.id}
            path={path}
            row={chosen}
            rows={rows}
            csrf={csrf}
            canWrite={canWrite}
            reload={reload}
          />
        </div>
      )}
    </div>
  );
}
