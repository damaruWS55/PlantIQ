"use client";

import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  Check,
  ChevronDown,
  Copy,
  Layers,
  LocateFixed,
  Minus,
  Navigation2,
  Pentagon,
  Plus,
  Ruler,
  Undo2,
  X,
} from "lucide-react";
import "ol/ol.css";
import { api, message } from "./api";
import Required from "./required";
import Vegetation from "./vegetation";
import { provinces } from "./field-data";
import { legendKey } from "./legend";
import {
  boundaries,
  defaults,
  importBoundary,
  mountMap,
  type Boundary,
  type Reading,
  type Tool,
} from "./boundary-view";

type Props = {
  tenant: string;
  province: string;
  account: string;
  csrf: string;
  permissions: string[];
};

function preferences(key: string) {
  const values = { ...defaults };
  try {
    const hidden = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(hidden)) {
      for (const name of Object.keys(values) as (keyof typeof defaults)[])
        values[name] = !hidden.includes(name);
    }
  } catch {
    /* Private browsing or damaged preferences. */
  }
  return values;
}

const origins = { synthetic: "fieldDemo", public: "gisPublic", survey: "gisSurvey" } as const;

export default function BoundaryMap({ tenant, province, account, csrf, permissions }: Props) {
  const t = useTranslations();
  const fmt = useFormatter();
  const path = "tenants/" + encodeURIComponent(tenant) + "/gis";
  const storageKey = legendKey(account, tenant) + ":gis";
  const canRead = permissions.includes("gis");
  const target = useRef<HTMLDivElement>(null);
  const coordinates = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const swipeStart = useRef(0);
  const evidence = useRef<HTMLDetailsElement>(null);
  const map = useRef<ReturnType<typeof mountMap> | null>(null);
  const [initial] = useState(() => preferences(storageKey));
  const [layers, setLayers] = useState(initial);
  const [temporary, setTemporary] = useState(false);
  const [legend, setLegend] = useState(false);
  const [status, setStatus] = useState(canRead ? "loading" : "gisUnavailable");
  const [attempt, setAttempt] = useState(0);
  const [tilesFailed, setTilesFailed] = useState(false);
  const [visible, setVisible] = useState<Boundary[]>([]);
  const [estates, setEstates] = useState<Boundary[]>([]);
  const [simulation, setSimulation] = useState(false);
  const [selected, setSelected] = useState<Boundary | null>(null);
  const [point, setPoint] = useState("");
  const [copied, setCopied] = useState(false);
  const [tool, setTool] = useState<Tool | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  const [canFinish, setFinish] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [block, setBlock] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const view = mountMap(
      target.current!,
      {
        visible: setVisible,
        selected: (row) => {
          setSelected(row);
          if (row) setLegend(false);
        },
        coordinate: (value) => {
          setCopied(false);
          setPoint(value);
        },
        tilesFailed: () => setTilesFailed(true),
        reading: setReading,
        canFinish: setFinish,
      },
      initial,
      province,
    );
    map.current = view;
    if (canRead) {
      boundaries(path, province, controller.signal)
        .then((data) => {
          if (controller.signal.aborted) return;
          view.populate(data);
          const rows: Boundary[] = data.map((feature) => feature.get("row"));
          setEstates(rows.filter((row) => row.featureType === "estate"));
          setSimulation(rows.some((row) => row.origin === "synthetic"));
          setStatus(rows.length ? "" : "gisEmpty");
        })
        .catch(() => {
          if (!controller.signal.aborted) setStatus("fieldLoadError");
        });
    }
    return () => {
      controller.abort();
      view.dispose();
      map.current = null;
    };
  }, [attempt, canRead, initial, path, province]);

  function changeLayers(next: typeof defaults) {
    setLayers(next);
    map.current?.layers(next);
    try {
      const hidden = Object.keys(next).filter((key) => !next[key as keyof typeof next]);
      if (hidden.length) localStorage.setItem(storageKey, JSON.stringify(hidden));
      else localStorage.removeItem(storageKey);
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
  }

  function changeTool(next: Tool | null) {
    setLegend(false);
    setFeedback("");
    setTool(next);
    setBlock(false);
    setPoint("");
    map.current?.tool(next);
  }

  async function loadFile(input: HTMLInputElement) {
    const selectedFile = input.files?.[0];
    input.value = "";
    if (!selectedFile) return;
    setImporting(true);
    setFeedback("");
    try {
      const geometry = await importBoundary(selectedFile);
      map.current?.preview(geometry);
    } catch {
      setFeedback("gisInvalid");
    } finally {
      setImporting(false);
    }
  }

  async function save(form: FormData) {
    if (saving || !reading?.area || !map.current) return;
    const parent = block ? estates.find((row) => row.id === form.get("estate")) : undefined;
    setSaving(true);
    setFeedback("");
    try {
      const result = await api<{ state: string }>(
        path,
        {
          kind: "create",
          geometry: map.current.geometry(),
          code: String(form.get("code")).trim().toUpperCase(),
          source: form.get("source"),
          origin: form.get("origin"),
          featureType: block ? "block" : "estate",
          estate: parent?.id,
          province: parent?.province ?? (province || form.get("province")),
        },
        csrf,
      );
      if (result.state !== "draft") throw new Error();
      changeTool(null);
      setFeedback("gisSaved");
    } catch (error) {
      setFeedback(message(error));
    } finally {
      setSaving(false);
    }
  }

  const hectares = (value: number) =>
    t("fieldAreaValue", {
      area: fmt.number(value / 10000, { maximumFractionDigits: 4 }),
    });
  const distance = (value: number) =>
    fmt.number(value >= 1000 ? value / 1000 : value, {
      style: "unit",
      unit: value >= 1000 ? "kilometer" : "meter",
      maximumFractionDigits: 2,
    });
  const layerNames = { estates: "gisEstates", blocks: "gisBlocks", labels: "gisCodes" } as const;
  return (
    <div className="gis-layout">
      <div className="gis-stage">
        <div className="gis-canvas">
          <div
            ref={target}
            className="gis-target"
            tabIndex={0}
            role="region"
            aria-label={t("gisMap")}
            onContextMenu={(e) => e.preventDefault()}
          />
          <div className="gis-controls gis-left">
            <span title={t("mapNorth")} aria-label={t("mapNorth")} role="img">
              <Navigation2 size={20} fill="currentColor" />
            </span>
            <button title={t("mapZoomIn")} onClick={() => map.current?.zoom(1)}>
              <Plus />
            </button>
            <button title={t("mapZoomOut")} onClick={() => map.current?.zoom(-1)}>
              <Minus />
            </button>
            <button title={t(province ? "gisFitProvince" : "gisFit")} onClick={() => map.current?.home()}>
              <LocateFixed />
            </button>
          </div>
          <div className="gis-controls gis-right">
            <button
              title={t("gisLayers")}
              aria-expanded={legend}
              disabled={!!tool}
              onClick={() => setLegend(!legend)}
            >
              <Layers />
            </button>
            <button
              title={t("gisMeasure")}
              aria-pressed={tool === "length" || tool === "area"}
              disabled={saving || tool === "draw"}
              onClick={() => changeTool(tool ? null : "length")}
            >
              <Ruler />
            </button>
            {permissions.includes("gisWrite") && canRead && (
              <button
                title={t("gisDraw")}
                aria-pressed={tool === "draw"}
                disabled={saving || !!tool}
                onClick={() => changeTool("draw")}
              >
                <Pentagon />
              </button>
            )}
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
        {tool && (
          <div className="gis-actions">
            {tool !== "draw" && (
              <>
                <button aria-pressed={tool === "length"} onClick={() => changeTool("length")}>
                  {t("gisLength")}
                </button>
                <button aria-pressed={tool === "area"} onClick={() => changeTool("area")}>
                  {t("fieldArea")}
                </button>
              </>
            )}
            <button disabled={saving || importing} onClick={() => changeTool(null)}>
              {t("fieldCancel")}
            </button>
            {!reading && (
              <>
                <button onClick={() => map.current?.undo()}>
                  <Undo2 size={16} />
                  {t("gisUndo")}
                </button>
                <button disabled={importing || !canFinish} onClick={() => map.current?.finish()}>
                  {t("gisFinish")}
                </button>
              </>
            )}
          </div>
        )}
        {point && (
          <div className="gis-point">
            <input
              ref={coordinates}
              aria-label={t("gisPoint")}
              readOnly
              value={point}
              onFocus={(e) => e.target.select()}
            />
            <button
              title={t("gisCopy")}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(point);
                  setCopied(true);
                } catch {
                  coordinates.current?.focus();
                }
              }}
            >
              {copied ? <Check /> : <Copy />}
            </button>
            <button title={t("wxClose")} onClick={() => setPoint("")}>
              <X />
            </button>
          </div>
        )}
        {tilesFailed && <p role="alert">{t("gisTilesFailed")}</p>}
      </div>
      <aside className="gis-side">
        {simulation && <span className="field-demo-note">{t("gisSimulation")}</span>}
        {legend ? (
          <section
            className="gis-legend"
            onTouchStart={(e) => {
              swipeStart.current = e.touches[0].clientY;
            }}
            onTouchEnd={(e) => {
              if (e.changedTouches[0].clientY - swipeStart.current > 60) setLegend(false);
            }}
          >
            <div className="gis-head">
              <h2>{t("gisLayers")}</h2>
              <button title={t("wxClose")} onClick={() => setLegend(false)}>
                <ChevronDown />
              </button>
            </div>
            {(Object.keys(layerNames) as (keyof typeof defaults)[]).map((name) => (
              <label key={name}>
                <i className={"gis-symbol gis-" + name} aria-hidden />
                {t(layerNames[name])}
                <input
                  type="checkbox"
                  checked={layers[name]}
                  onChange={() => changeLayers({ ...layers, [name]: !layers[name] })}
                />
              </label>
            ))}
            <button onClick={() => changeLayers(defaults)}>{t("mapReset")}</button>
            {temporary && <p role="status">{t("mapTemporary")}</p>}
          </section>
        ) : tool ? (
          <section className="gis-sketch">
            <h2>{t(tool === "draw" ? "gisDraw" : "gisMeasure")}</h2>
            {tool === "draw" && !reading && (
              <>
                <input
                  hidden
                  ref={file}
                  type="file"
                  accept=".geojson,.json,.kml"
                  onChange={(e) => void loadFile(e.target)}
                />
                <button disabled={importing} onClick={() => file.current?.click()}>
                  {t("gisImport")}
                </button>
                <p>{t("gisFileHint")}</p>
              </>
            )}
            {!reading ? (
              <p>{t(tool === "length" ? "gisLineHelp" : "gisAreaHelp")}</p>
            ) : (
              <>
                <p>{t("gisEstimate")}</p>
                <strong>
                  {tool !== "length" && hectares(reading.area) + " · "}
                  {t(tool === "length" ? "gisLength" : "gisPerimeter")} {distance(reading.length)}
                </strong>
                <p>{t("gisMove")}</p>
                {tool === "draw" && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void save(new FormData(e.currentTarget));
                    }}
                  >
                    <label>
                      {t("gisKind")}
                      <select
                        value={block ? "block" : "estate"}
                        onChange={(e) => setBlock(e.target.value === "block")}
                      >
                        <option value="estate">{t("fieldEstate")}</option>
                        <option value="block" disabled={!estates.length}>
                          {t("fieldBlock")}
                        </option>
                      </select>
                    </label>
                    {block ? (
                      <label>
                        <Required>{t("fieldEstate")}</Required>
                        <select name="estate" required>
                          {estates.map((row) => (
                            <option key={row.id} value={row.id}>
                              {row.code} · {provinces[row.province]}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      !province && (
                        <label>
                          <Required>{t("fieldProvince")}</Required>
                          <select name="province" required defaultValue="">
                            <option disabled value="">
                              {t("gisChooseProvince")}
                            </option>
                            {Object.entries(provinces).map(([code, name]) => (
                              <option key={code} value={code}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )
                    )}
                    <label>
                      <Required>{t("gisCode")}</Required>
                      <input name="code" pattern="[a-zA-Z0-9][a-zA-Z0-9\-]{1,63}" required />
                    </label>
                    <label>
                      {t("gisOrigin")}
                      <select name="origin">
                        {Object.entries(origins).map(([key, value]) => (
                          <option key={key} value={key}>
                            {t(value)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <Required>{t("siteSource")}</Required>
                      <input name="source" required maxLength={200} />
                    </label>
                    <button disabled={saving || !reading.area}>{t("gisSave")}</button>
                  </form>
                )}
              </>
            )}
          </section>
        ) : (
          <>
            {selected && (
              <section
                className="gis-selected"
                key={selected.id}
                onTouchStart={(e) => {
                  swipeStart.current = e.touches[0].clientY;
                }}
                onTouchEnd={(e) => {
                  const shift = swipeStart.current - e.changedTouches[0].clientY;
                  if (evidence.current && Math.abs(shift) > 45) evidence.current.open = shift > 0;
                }}
              >
                <div className="gis-head">
                  <h2>{selected.code}</h2>
                  <button title={t("wxClose")} onClick={() => map.current?.select(null)}>
                    <X />
                  </button>
                </div>
                <strong>{hectares(selected.areaM2)}</strong>
                <p>
                  {t("gisApproved")} · {t(origins[selected.origin])}
                </p>
                {selected.featureType === "block" && selected.revision && (
                  <Vegetation path={path} block={selected.id} revision={selected.revision}
                    getMap={() => map.current?.map} />
                )}
                <details ref={evidence}>
                  <summary>{t("fieldEvidence")}</summary>
                  {selected.source}
                </details>
              </section>
            )}
            <div className="gis-head">
              <h2>{t("gisVisible")}</h2>
              <strong>{fmt.number(visible.length)}</strong>
            </div>
            {status ? (
              <p role="status">{t(status)}</p>
            ) : (
              !visible.length && <p>{t("gisOffscreen")}</p>
            )}
            {status === "fieldLoadError" && (
              <button
                onClick={() => {
                  setStatus("loading");
                  setAttempt(attempt + 1);
                  setTilesFailed(false);
                }}
              >
                {t("retry")}
              </button>
            )}
            <div className="gis-list">
              {visible.map((row) => (
                <button
                  key={row.id}
                  aria-pressed={row.id === selected?.id}
                  onClick={() => map.current?.select(row)}
                >
                  <span>
                    <b>{row.code}</b>
                    <small>
                      {provinces[row.province]} · {t(origins[row.origin])}
                    </small>
                  </span>
                  {hectares(row.areaM2)}
                </button>
              ))}
            </div>
            <p className="gis-hint">{t("gisHint")}</p>
          </>
        )}
        {feedback && <p role="status">{t(feedback)}</p>}
      </aside>
    </div>
  );
}
