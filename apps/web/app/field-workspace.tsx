"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  ArrowRight,
  Menu,
  X,
  Map as MapIcon,
  Users,
  History,
  Trees,
  Layers,
  Scan,
  Mountain,
  Leaf,
  CloudRain,
  Sprout,
  ChevronRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronDown,
  LayoutDashboard,
  List,
  LogOut,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import {
  alertKinds,
  demoPortfolio,
  priorities,
  provinces,
  type FieldAlert,
  type FieldBlock,
} from "./field-data";

import { EstateMap, ParcelPlan } from "./estate-map";
import { useLegend } from "./legend";
import Weather from "./weather";
import Sites from "./sites";

const BoundaryMap = dynamic(() => import("./boundary-map"), { ssr: false });
const BoundaryReview = dynamic(() => import("./boundary-review"), { ssr: false });

type AdminPage = "audit" | "members";
type Page =
  | "fieldMap"
  | "fieldOverview"
  | "fieldBlocks"
  | "fieldAlerts"
  | "weatherData"
  | "sites"
  | AdminPage;
type Detail = { kind: "estate" | "block" | "alert"; id: string };
type Filters = { estate: string; kind: string; priority: string; from: string; to: string };
const emptyFilters: Filters = { estate: "", kind: "", priority: "", from: "", to: "" };
const mainPages = [
  { name: "fieldOverview", Icon: LayoutDashboard },
  { name: "fieldMap", Icon: MapIcon },
  { name: "fieldBlocks", Icon: List },
  { name: "fieldAlerts", Icon: Bell },
  { name: "weatherData", Icon: CloudRain },
  { name: "sites", Icon: Sprout },
] as const;
const descriptions = {
  vegetation: ["fieldTitleVegetation", "fieldSourceVegetation", "fieldReasonVegetation"],
  weather: ["fieldTitleWeather", "fieldSourceWeather", "fieldReasonWeather"],
  land: ["fieldTitleLand", "fieldSourceLand", "fieldReasonLand"],
} as const;

type Column = { label: string; value: ReactNode };
type Row = { id: string; cells: Column[] };

function Register({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <table className="field-register" role="table" aria-label={title}>
      <thead role="rowgroup">
        <tr role="row">
          {rows[0].cells.map(({ label }) => (
            <th role="columnheader" scope="col" key={label}>
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map(({ id, cells }) => (
          <tr key={id} role="row">
            {cells.map(({ label, value }, index) => (
              <td key={label} role="cell">
                {index > 0 && (
                  <span className="field-cell-label" aria-hidden="true">
                    {label}
                  </span>
                )}
                {value}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Facts({ values }: { values: Column[] }) {
  return (
    <dl className="field-facts">
      {values.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function FilterFields({
  value,
  change,
  estates,
  alerts,
  estateName,
}: {
  value: Filters;
  change: (value: Filters) => void;
  estates: string[];
  alerts: boolean;
  estateName: (id: string) => string;
}) {
  const t = useTranslations();
  return (
    <div className="field-filter-fields">
      <label>
        {t("fieldEstate")}
        <select value={value.estate} onChange={(e) => change({ ...value, estate: e.target.value })}>
          <option value="">{t("fieldAllEstates")}</option>
          {estates.map((estate) => (
            <option key={estate} value={estate}>
              {estateName(estate)}
            </option>
          ))}
        </select>
      </label>
      {alerts && (
        <>
          <label>
            {t("fieldKind")}
            <select value={value.kind} onChange={(e) => change({ ...value, kind: e.target.value })}>
              <option value="">{t("fieldAllKinds")}</option>
              {alertKinds.map((kind) => (
                <option key={kind} value={kind}>
                  {t(kind)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("fieldPriority")}
            <select
              value={value.priority}
              onChange={(e) => change({ ...value, priority: e.target.value })}
            >
              <option value="">{t("fieldAllPriorities")}</option>
              {priorities.map((priority) => (
                <option key={priority} value={priority}>
                  {t(priority)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("fieldFrom")}
            <input
              type="date"
              value={value.from}
              onChange={(e) => change({ ...value, from: e.target.value })}
            />
          </label>
          <label>
            {t("fieldTo")}
            <input
              type="date"
              value={value.to}
              onChange={(e) => change({ ...value, to: e.target.value })}
            />
          </label>
        </>
      )}
    </div>
  );
}

export default function FieldWorkspace({
  csrf,
  header,
  organization,
  tenantId,
  permissions,
  allowed,
  scopeControls,
  signOut,
  account,
  status,
  retry,
  adminContent,
  regionSummary,
}: {
  header: ReactNode;
  organization: string;
  tenantId: string;
  csrf: string;
  permissions: string[];
  allowed: AdminPage[];
  scopeControls: ReactNode;
  signOut: () => void;
  account: string;
  status: "loading" | "ready" | "error";
  retry: () => void;
  adminContent: (page: AdminPage) => ReactNode;
  regionSummary: ReactNode;
}) {
  const t = useTranslations();
  const fmt = useFormatter();
  const locale = useLocale();
  const [compact, setCompact] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const mapReturn = useRef<{ id: string; y: number } | null>(null);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1025px)");
    const close = () => drawer.current?.close();
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);
  const [page, setPage] = useState<Page>("fieldOverview");
  const [province, setProvince] = useState("");
  const [mapMode, setMapMode] = useState(permissions.includes("gis") ? "gis" : "plans");
  const [blockSearch, setBlockSearch] = useState("");
  const [alertSearch, setAlertSearch] = useState("");
  const [blockFilters, setBlockFilters] = useState(emptyFilters);
  const [alertFilters, setAlertFilters] = useState(emptyFilters);
  const [draft, setDraft] = useState(emptyFilters);
  const [trail, setTrail] = useState<Detail[]>([]);
  const filterDialog = useRef<HTMLDialogElement>(null);
  const filterButton = useRef<HTMLButtonElement>(null);
  const accountMenu = useRef<HTMLDetailsElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const portfolio = useMemo(() => demoPortfolio(organization), [organization]);
  const legend = useLegend(account, tenantId, portfolio.blocks);
  const { styles } = legend;
  const provinceOptions = useMemo(
    () => Object.entries(provinces).sort(([, a], [, b]) => a.localeCompare(b, locale)),
    [locale],
  );
  const blocks = portfolio.blocks.filter((block) => !province || block.province === province);
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const alerts = portfolio.alerts.filter((alert) => byId.has(alert.block));
  const estates = [...new Set(blocks.map((block) => block.estate))];
  const last = trail.at(-1);
  const selectedBlock = last?.kind === "block" ? byId.get(last.id) : undefined;
  const selectedAlert =
    last?.kind === "alert" ? alerts.find((alert) => alert.id === last.id) : undefined;
  const alertBlock = selectedAlert && byId.get(selectedAlert.block);
  const isAdmin = page === "members" || page === "audit";
  const alertPage = page === "fieldAlerts";
  const filters = alertPage ? alertFilters : blockFilters;
  const setFilters = alertPage ? setAlertFilters : setBlockFilters;
  const activeCount = Object.values(filters).filter(Boolean).length;
  const dateInvalid = (value: Filters) => Boolean(value.from && value.to && value.from > value.to);
  const navPage =
    page === "fieldMap"
      ? page
      : selectedBlock
        ? "fieldBlocks"
        : selectedAlert
          ? "fieldAlerts"
          : page;
  const selectedEstate = last?.kind === "estate" ? last.id : undefined;
  const title = selectedEstate
    ? t("fieldEstateName", { id: selectedEstate })
    : selectedBlock
      ? t("fieldName", { id: selectedBlock.id })
      : selectedAlert
        ? t(descriptions[selectedAlert.kind][0])
        : t(page);
  const screenKey = page + (last?.id ?? "");
  const previousScreen = useRef(screenKey);

  useEffect(() => {
    if (previousScreen.current !== screenKey) {
      const origin = mapReturn.current;
      if (screenKey === "fieldMap" && origin) {
        document.getElementById("estate-" + origin.id)?.focus({ preventScroll: true });
        window.scrollTo(0, origin.y);
        mapReturn.current = null;
      } else {
        heading.current?.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      }
      previousScreen.current = screenKey;
    }
  }, [screenKey]);

  function navigate(next: Page) {
    drawer.current?.close();
    mapReturn.current = null;
    setTrail([]);
    setPage(next);
    if (accountMenu.current) accountMenu.current.open = false;
  }

  function changeProvince(value: string) {
    mapReturn.current = null;
    setProvince(value);
    setTrail([]);
    const nextEstates = new Set(
      portfolio.blocks
        .filter((block) => !value || block.province === value)
        .map((block) => block.estate),
    );
    setBlockFilters((previous) =>
      nextEstates.has(previous.estate) ? previous : { ...previous, estate: "" },
    );
    setAlertFilters((previous) =>
      nextEstates.has(previous.estate) ? previous : { ...previous, estate: "" },
    );
  }

  const estateName = (id: string) => t("fieldEstateName", { id });
  const blockName = (id: string) => t("fieldName", { id });
  const area = (amount: number) =>
    t("fieldAreaValue", { area: fmt.number(amount, { maximumFractionDigits: 1 }) });
  const date = (value: string) =>
    fmt.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });
  const priority = (value: FieldAlert["priority"]) => (
    <span className="field-priority" data-priority={value}>
      {t(value)}
    </span>
  );
  const open = (kind: Detail["kind"], id: string) =>
    setTrail((previous) => {
      const existing = previous.findIndex((item) => item.kind === kind && item.id === id);
      return existing < 0 ? [...previous, { kind, id }] : previous.slice(0, existing + 1);
    });
  const conditions = (block: FieldBlock) => [
    { label: t("fieldDataState"), value: t(block.data) },
    { label: t("fieldSlope"), value: fmt.number(block.slope / 100, { style: "percent" }) },
    { label: t("fieldCover"), value: t(styles[block.id]?.cover ?? block.cover) },
  ];
  const rowButton = (label: string, action: () => void) => (
    <button type="button" className="field-row-link" onClick={action}>
      {label}
      <ArrowUpRight size={16} aria-hidden="true" />
    </button>
  );

  const normalizedSearch = blockSearch.trim().toLocaleLowerCase(locale);
  const alertQuery = alertSearch.trim().toLocaleLowerCase(locale);
  const matchingBlocks = blocks.filter(
    (block) =>
      (!blockFilters.estate || blockFilters.estate === block.estate) &&
      blockName(block.id).toLocaleLowerCase(locale).includes(normalizedSearch),
  );
  const matchingAlerts = dateInvalid(alertFilters)
    ? []
    : alerts.filter((alert) => {
        const day = alert.time.slice(0, 10);
        return (
          (!alertQuery ||
            [t(descriptions[alert.kind][0]), blockName(alert.block)].some((text) =>
              text.toLocaleLowerCase(locale).includes(alertQuery),
            )) &&
          (!alertFilters.estate || byId.get(alert.block)?.estate === alertFilters.estate) &&
          (!alertFilters.kind || alert.kind === alertFilters.kind) &&
          (!alertFilters.priority || alert.priority === alertFilters.priority) &&
          (!alertFilters.from || day >= alertFilters.from) &&
          (!alertFilters.to || day <= alertFilters.to)
        );
      });
  function alertRegister(items: FieldAlert[]) {
    if (!items.length) return <p className="field-empty">{t("fieldNoAlerts")}</p>;
    const rows = items.map((alert) => ({
      id: alert.id,
      cells: [
        {
          label: t("fieldAlertTitle"),
          value: rowButton(t(descriptions[alert.kind][0]), () => open("alert", alert.id)),
        },
        { label: t("fieldBlock"), value: blockName(alert.block) },
        { label: t("fieldKind"), value: t(alert.kind) },
        { label: t("fieldPriority"), value: priority(alert.priority) },
        { label: t("fieldTime"), value: date(alert.time) },
        { label: t("fieldEvidence"), value: t(descriptions[alert.kind][1]) },
      ],
    }));
    return <Register title={t("fieldAlerts")} rows={rows} />;
  }
  function blockRegister(items: FieldBlock[]) {
    return (
      <Register
        title={t("fieldBlocks")}
        rows={items.map((block) => ({
          id: block.id,
          cells: [
            {
              label: t("fieldBlockName"),
              value: rowButton(blockName(block.id), () => open("block", block.id)),
            },
            {
              label: t("fieldEstate"),
              value: (
                <>
                  {estateName(block.estate)}
                  <small className="field-place">{provinces[block.province]}</small>
                </>
              ),
            },
            { label: t("fieldArea"), value: area(block.area) },
            {
              label: t("fieldActiveAlerts"),
              value: fmt.number(alerts.filter((alert) => alert.block === block.id).length),
            },
            { label: t("fieldDataState"), value: t(block.data) },
          ],
        }))}
      />
    );
  }
  const adminButtons = allowed.map((name) => (
    <button
      type="button"
      key={name}
      title={t(name)}
      aria-current={page === name ? "page" : undefined}
      onClick={() => navigate(name)}
    >
      {name === "audit" ? <History size={20} aria-hidden /> : <Users size={20} aria-hidden />}
      <span>{t(name)}</span>
    </button>
  ));
  const primaryButtons = mainPages
    .filter(
      ({ name }) => (name !== "weatherData" && name !== "sites") || permissions.includes(name),
    )
    .map(({ name, Icon }) => (
      <button
        type="button"
        key={name}
        title={t(name)}
        aria-current={navPage === name ? "page" : undefined}
        onClick={() => navigate(name)}
      >
        <Icon size={20} aria-hidden="true" />
        <span>{t(name)}</span>
      </button>
    ));
  const navigation = (
    <>
      <nav className="field-main-nav" aria-label={t("fieldNav")}>
        {primaryButtons}
      </nav>
      {!!allowed.length && (
        <nav className="field-admin-nav" aria-label={t("fieldAdmin")}>
          <p>{t("fieldAdmin")}</p>
          {adminButtons}
        </nav>
      )}
    </>
  );
  const filterFields = { estates, alerts: alertPage, estateName };
  const areas = new Map<string, number>();
  for (const block of blocks) {
    const name = provinces[block.province];
    areas.set(name, (areas.get(name) ?? 0) + block.area);
  }
  const ranked = [...areas].sort((a, b) => b[1] - a[1]);
  const metrics = [
    { label: t("fieldEstates"), value: fmt.number(estates.length), Icon: Trees },
    { label: t("fieldBlocks"), value: fmt.number(blocks.length), Icon: Layers },
    {
      label: t("fieldAreaTotal"),
      value: area(blocks.reduce((total, b) => total + b.area, 0)),
      Icon: Scan,
    },
    { label: t("fieldActiveAlerts"), value: fmt.number(alerts.length), Icon: Bell },
  ];
  const highAlerts = alerts.filter((alert) => alert.priority === "high");
  const showMap = page === "fieldMap" && (!last || !!selectedEstate);
  const scope = (
    <div className="field-scope">
      {scopeControls}
      {!isAdmin && (
        <label>
          {t("fieldProvince")}
          <select value={province} onChange={(e) => changeProvince(e.target.value)}>
            <option value="">{t("fieldAllProvinces")}</option>
            {provinceOptions.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
  const inList = !last && (page === "fieldBlocks" || alertPage);
  const weatherCode = blocks[0]?.province;
  const weather = weatherCode && blocks.length > 0 && permissions.includes("weatherSummary") && (
    <Weather
      key={weatherCode}
      tenant={tenantId}
      province={weatherCode}
      detail={page === "weatherData"}
      canExport={permissions.includes("weatherExport")}
      onHistory={permissions.includes("weatherData") ? () => navigate("weatherData") : undefined}
    />
  );
  const results = alertPage ? matchingAlerts.length : matchingBlocks.length;

  return (
    <>
      <header>
        <div className="field-menu-slot">
          <button
            type="button"
            className="field-toggle field-desktop"
            aria-expanded={!compact}
            aria-label={t(compact ? "fieldExpand" : "fieldCollapse")}
            onClick={() => setCompact(!compact)}
          >
            <Menu aria-hidden />
          </button>
        </div>
        <button
          type="button"
          className="field-toggle field-mobile"
          aria-label={t("fieldMenuOpen")}
          aria-haspopup="dialog"
          onClick={() => drawer.current?.showModal()}
        >
          <Menu aria-hidden />
        </button>
        {header}
        <div className="field-account-controls">
          <details ref={accountMenu} className="field-account">
            <summary aria-label={t("fieldAccount")}>
              <UserRound size={19} aria-hidden="true" />
              <ChevronDown size={14} aria-hidden="true" />
            </summary>
            <div className="field-account-menu">
              <span>{account}</span>
              <button type="button" onClick={signOut}>
                <LogOut size={16} aria-hidden="true" />
                {t("logout")}
              </button>
            </div>
          </details>
        </div>
      </header>
      <dialog
        className="field-drawer"
        ref={drawer}
        aria-label={t("fieldNav")}
        onClick={(event) => {
          if (event.clientX > event.currentTarget.getBoundingClientRect().right)
            drawer.current?.close();
        }}
      >
        <div className="field-section-heading">
          <strong>{t("brand")}</strong>
          <button
            type="button"
            className="field-toggle"
            aria-label={t("fieldMenuClose")}
            onClick={() => drawer.current?.close()}
          >
            <X aria-hidden />
          </button>
        </div>
        {navigation}
      </dialog>
      <div className="workspace field-shell" data-compact={compact}>
        <aside className="field-sidebar">{navigation}</aside>
        <div className="field-content">
          <div className="field-heading">
            <div className="field-title">
              {!!trail.length && (
                <button
                  className="field-action field-back"
                  type="button"
                  onClick={() => setTrail((previous) => previous.slice(0, -1))}
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                  {t(
                    selectedEstate
                      ? "fieldMapBack"
                      : trail.at(-2)?.kind === "estate"
                        ? "estateBack"
                        : "fieldBack",
                  )}
                </button>
              )}
              <h1 ref={heading} tabIndex={-1}>
                {title}
              </h1>
              {!isAdmin && page !== "weatherData" && !(showMap && mapMode !== "plans") && (
                <span className="field-demo-note">{t("fieldDemo")}</span>
              )}
            </div>
            {(isAdmin || (last && !showMap)) && scope}
          </div>
          {!isAdmin && !last && !showMap && (
            <div className="field-controls">
              {status === "ready" && !!blocks.length && inList && (
                <section className="field-toolbar" aria-label={t("fieldFilters")}>
                  <label className="field-search">
                    {t(alertPage ? "fieldAlertSearch" : "fieldSearch")}
                    <input
                      type="search"
                      value={alertPage ? alertSearch : blockSearch}
                      onChange={(e) =>
                        (alertPage ? setAlertSearch : setBlockSearch)(e.target.value)
                      }
                    />
                  </label>
                  <div className="field-desktop-filters">
                    <FilterFields {...filterFields} value={filters} change={setFilters} />
                    <button
                      type="button"
                      className="field-action"
                      onClick={() => setFilters(emptyFilters)}
                      disabled={!activeCount}
                    >
                      {t("fieldReset")}
                    </button>
                  </div>
                  <button
                    type="button"
                    className="field-action field-mobile-filter"
                    ref={filterButton}
                    onClick={() => {
                      setDraft(filters);
                      filterDialog.current?.showModal();
                    }}
                  >
                    <SlidersHorizontal size={17} aria-hidden="true" />
                    {t("fieldFilters")}
                    {!!activeCount && <span>{t("fieldFilterCount", { count: activeCount })}</span>}
                  </button>
                </section>
              )}
              {scope}
            </div>
          )}
          {showMap && (
            <section className="map-panel" aria-label={t("fieldMap")}>
              <div className="map-toolbar">
                {selectedEstate ? <p className="map-caption">{t("estateNote")}</p> : (
                  <div className="gis-mode" role="group" aria-label={t("fieldMap")}>
                    <button aria-pressed={mapMode === "gis"} onClick={() => setMapMode("gis")}>
                      <MapIcon size={17} aria-hidden />{t("gisMap")}
                    </button>
                    {permissions.includes("gis") && (
                      <button aria-pressed={mapMode === "review"} onClick={() => setMapMode("review")}>
                        {t("grTitle")}
                      </button>
                    )}
                    <button aria-pressed={mapMode === "plans"} onClick={() => setMapMode("plans")}>
                      {t("gisPlans")}
                    </button>
                  </div>
                )}
                {scope}
              </div>
              {!selectedEstate && mapMode === "plans" && <p className="map-caption">{t("fieldMapNote")}</p>}
              {status === "ready" &&
                (mapMode === "review" ? (
                  <BoundaryReview key={tenantId + ":" + province} tenant={tenantId}
                    province={province} csrf={csrf} canWrite={permissions.includes("gisWrite")} />
                ) : mapMode === "gis" ? (
                  <BoundaryMap
                    key={tenantId + ":" + province}
                    tenant={tenantId}
                    province={province}
                    account={account}
                    csrf={csrf}
                    permissions={permissions}
                  />
                ) : selectedEstate ? (
                  <EstateMap
                    legend={legend}
                    parcels={blocks.filter((block) => block.estate === selectedEstate)}
                    area={area}
                    onBlock={(id) => open("block", id)}
                  />
                ) : blocks.length ? (
                  <div className="estate-plans">
                    {estates.map((estate) => {
                      const parcels = blocks.filter((block) => block.estate === estate);
                      return (
                        <section className="estate-plan" key={estate}>
                          <div className="field-section-heading">
                            <h2>{estateName(estate)}</h2>
                            <span>{provinces[parcels[0].province]}</span>
                          </div>
                          <button
                            type="button"
                            className="estate-preview"
                            id={"estate-" + estate}
                            aria-label={t("openEstate", { estate: estateName(estate) })}
                            onClick={() => {
                              mapReturn.current = { id: estate, y: window.scrollY };
                              open("estate", estate);
                            }}
                          >
                            <ParcelPlan
                              parcels={parcels}
                              area={area}
                              styles={styles}
                              hidden={legend.hidden[estate]}
                            />
                          </button>
                        </section>
                      );
                    })}
                  </div>
                ) : (
                  <p role="status" className="field-empty">
                    {t("fieldNoProvince")}
                  </p>
                ))}
            </section>
          )}
          {status === "loading" && (
            <p role="status" className="field-empty">
              {t("loading")}
            </p>
          )}
          {status === "error" && (
            <div className="field-empty">
              <p role="alert">{t("fieldLoadError")}</p>
              <button type="button" className="field-action" onClick={retry}>
                {t("retry")}
              </button>
            </div>
          )}
          {status === "ready" && isAdmin && allowed.includes(page) && adminContent(page)}
          {status === "ready" && !isAdmin && !showMap && (
            <>
              {!blocks.length && page !== "sites" && (
                <p role="status" className="field-empty">
                  {t("fieldNoProvince")}
                </p>
              )}
              {page === "weatherData" && weather}
              {page === "sites" && permissions.includes("sites") && (
                <Sites
                  key={tenantId + ":" + province}
                  tenant={tenantId}
                  province={province}
                  csrf={csrf}
                  permissions={permissions}
                  onWeather={(code) => {
                    changeProvince(code);
                    navigate("weatherData");
                  }}
                />
              )}
              {!!blocks.length && !last && page === "fieldOverview" && (
                <>
                  <div className="field-overview">
                    <section className="field-section priority-list">
                      <div className="field-section-heading">
                        <h2>{t("fieldPriorityQueue")}</h2>
                        <button
                          type="button"
                          className="field-row-link"
                          onClick={() => navigate("fieldAlerts")}
                        >
                          {t("fieldAllAlerts")} <ArrowRight size={16} aria-hidden />
                        </button>
                      </div>
                      {highAlerts.length ? (
                        <ul>
                          {highAlerts.map((alert) => {
                            const block = byId.get(alert.block)!;
                            const Icon = { vegetation: Leaf, weather: CloudRain, land: Mountain }[
                              alert.kind
                            ];
                            return (
                              <li key={alert.id}>
                                <button
                                  type="button"
                                  onClick={() => open("alert", alert.id)}
                                  aria-label={t(descriptions[alert.kind][0])}
                                  aria-describedby={"info-" + alert.id}
                                >
                                  <Icon size={22} aria-hidden />
                                  <span>
                                    <strong>{t(descriptions[alert.kind][0])}</strong>
                                    <span id={"info-" + alert.id}>
                                      {blockName(alert.block)}, {provinces[block.province]}
                                    </span>
                                  </span>
                                  <time dateTime={alert.time}>{date(alert.time)}</time>
                                  <ChevronRight size={18} aria-hidden />
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="field-empty">{t("fieldNoHigh")}</p>
                      )}
                    </section>
                    {weather}
                    <section className="field-section area-chart">
                      <div className="field-section-heading">
                        <h2>{t("fieldAreaChart")}</h2>
                        <button
                          type="button"
                          className="field-row-link"
                          onClick={() => navigate("fieldMap")}
                        >
                          {t("fieldMapLink")} <MapIcon size={17} aria-hidden />
                        </button>
                      </div>
                      <dl>
                        {ranked.map(([name, amount]) => (
                          <div key={name}>
                            <dt>{name}</dt>
                            <dd>
                              {area(amount)}
                              <span className="area-track" aria-hidden>
                                <span style={{ width: (100 * amount) / ranked[0][1] + "%" }} />
                              </span>
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  </div>
                  <section className="field-section field-totals">
                    <h2>{t("fieldRegionSummary")}</h2>
                    <dl>
                      {metrics.map(({ label, value, Icon }) => (
                        <div key={label}>
                          <dt>
                            <Icon size={20} aria-hidden />
                            {label}
                          </dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                  {regionSummary}
                </>
              )}
              {!!blocks.length && inList && (
                <>
                  <dialog
                    ref={filterDialog}
                    className="field-filter-sheet"
                    aria-labelledby="field-filter-title"
                    onClose={() => filterButton.current?.focus()}
                  >
                    <form
                      className="field-filter-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (dateInvalid(draft)) return;
                        setFilters(draft);
                        filterDialog.current?.close();
                      }}
                    >
                      <h2 id="field-filter-title">{t("fieldFilters")}</h2>
                      <FilterFields {...filterFields} value={draft} change={setDraft} />
                      {dateInvalid(draft) && (
                        <p role="alert" className="error">
                          {t("fieldDateError")}
                        </p>
                      )}
                      <div className="field-filter-actions">
                        <button
                          type="button"
                          className="field-action"
                          onClick={() => setDraft(emptyFilters)}
                        >
                          {t("fieldReset")}
                        </button>
                        <button
                          type="button"
                          className="field-action"
                          onClick={() => filterDialog.current?.close()}
                        >
                          {t("fieldCancel")}
                        </button>
                        <button
                          type="submit"
                          className="field-primary"
                          disabled={dateInvalid(draft)}
                        >
                          {t("fieldApply")}
                        </button>
                      </div>
                    </form>
                  </dialog>
                  {alertPage && dateInvalid(filters) ? (
                    <p className="error" role="alert">
                      {t("fieldDateError")}
                    </p>
                  ) : (
                    <>
                      <p role="status" className="field-results">
                        {t("fieldResults", { count: results })}
                      </p>
                      {!results ? (
                        <p className="field-empty">
                          {alertPage && !alerts.length ? t("fieldNoAlerts") : t("fieldNoMatches")}
                        </p>
                      ) : alertPage ? (
                        alertRegister(matchingAlerts)
                      ) : (
                        blockRegister(matchingBlocks)
                      )}
                    </>
                  )}
                </>
              )}
              {selectedBlock && (
                <div className="field-detail" key={selectedBlock.id}>
                  <section className="field-section">
                    <h2>{t("fieldConditions")}</h2>
                    <Facts
                      values={[
                        { label: t("fieldEstate"), value: estateName(selectedBlock.estate) },
                        { label: t("fieldProvince"), value: provinces[selectedBlock.province] },
                        { label: t("fieldArea"), value: area(selectedBlock.area) },
                        ...conditions(selectedBlock),
                      ]}
                    />
                  </section>
                  <section className="field-section">
                    <h2>{t("fieldRelated")}</h2>
                    {alertRegister(alerts.filter((alert) => alert.block === selectedBlock.id))}
                  </section>
                </div>
              )}
              {selectedAlert && (
                <div className="field-detail" key={selectedAlert.id}>
                  <section className="field-section field-review">
                    <div className="field-section-heading">
                      <h2>{t("fieldReason")}</h2>
                      <span>{t("fieldReadOnly")}</span>
                    </div>
                    <p>{t(descriptions[selectedAlert.kind][2])}</p>
                    <Facts
                      values={[
                        { label: t("fieldPriority"), value: priority(selectedAlert.priority) },
                        { label: t("fieldTime"), value: date(selectedAlert.time) },
                        {
                          label: t("fieldBlock"),
                          value: rowButton(blockName(selectedAlert.block), () =>
                            open("block", selectedAlert.block),
                          ),
                        },
                      ]}
                    />
                  </section>
                  {alertBlock && (
                    <section className="field-section">
                      <h2>{t("fieldConditions")}</h2>
                      <Facts values={conditions(alertBlock)} />
                    </section>
                  )}
                  <section className="field-section field-review">
                    <h2>{t("fieldEvidence")}</h2>
                    <p>{t(descriptions[selectedAlert.kind][1])}</p>
                    <p>{t("fieldSourceNote")}</p>
                  </section>
                  <section className="field-section field-review">
                    <h2>{t("fieldChecklist")}</h2>
                    <ul>
                      {(
                        [
                          "fieldCheckBoundary",
                          "fieldCheckEvidence",
                          "fieldCheckUncertainty",
                        ] as const
                      ).map((key) => (
                        <li key={key}>
                          <Check size={16} aria-hidden="true" />
                          {t(key)}
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
