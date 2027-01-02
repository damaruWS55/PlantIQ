import Feature from "ol/Feature";
import Map from "ol/Map";
import View from "ol/View";
import ScaleLine from "ol/control/ScaleLine";
import { createEmpty, extend, isEmpty, type Extent } from "ol/extent";
import GeoJSON from "ol/format/GeoJSON";
import Point from "ol/geom/Point";
import LineString from "ol/geom/LineString";
import Polygon from "ol/geom/Polygon";
import MultiPolygon from "ol/geom/MultiPolygon";
import Draw from "ol/interaction/Draw";
import Modify from "ol/interaction/Modify";
import TileLayer from "ol/layer/Tile";
import VectorLayer from "ol/layer/Vector";
import { fromLonLat, toLonLat, transformExtent } from "ol/proj";
import Cluster from "ol/source/Cluster";
import OSM from "ol/source/OSM";
import VectorSource from "ol/source/Vector";
import { getArea, getLength } from "ol/sphere";
import { Circle, Fill, Stroke, Style, Text } from "ol/style";
import { api } from "./api";
import type { provinces } from "./field-data";
import { mapFrame } from "./province-frames";

export type Boundary = {
  id: string;
  revision: number;
  featureType: "estate" | "block";
  province: keyof typeof provinces;
  code: string;
  source: string;
  origin: "synthetic" | "survey" | "public";
  areaM2: number;
};
type Page = {
  type: "FeatureCollection";
  features: { id: string; properties: Boundary & { state: string } }[];
  nextBefore: number | null;
};
export type Tool = "length" | "area" | "draw";
export type Reading = { length: number; area: number };
export const defaults = { estates: true, blocks: true, labels: true };
type Events = {
  visible: (rows: Boundary[]) => void;
  selected: (row: Boundary | null) => void;
  coordinate: (value: string) => void;
  tilesFailed: () => void;
  reading: (value: Reading | null) => void;
  canFinish: (value: boolean) => void;
};

const projection = { featureProjection: "EPSG:3857", dataProjection: "EPSG:4326" };
const json = new GeoJSON();

// Import only coordinates. Do not attach file properties, KML links or styles to the map.
export async function importBoundary(file: File) {
  if (file.size > 512 * 1024) throw new Error();
  const raw = await file.text();
  let shape;
  if (/\.kml$/i.test(file.name)) {
    if (/<!DOCTYPE/i.test(raw)) throw new Error();
    const doc = new DOMParser().parseFromString(raw, "application/xml");
    if (doc.querySelector("parsererror")) throw new Error();
    doc
      .querySelectorAll("Style, StyleMap, NetworkLink, description, ExtendedData")
      .forEach((node) => node.remove());
    const { default: KML } = await import("ol/format/KML");
    const features = new KML({ extractStyles: false, showPointNames: false }).readFeatures(doc);
    if (features.length !== 1) throw new Error();
    shape = features[0].getGeometry();
  } else {
    const data = JSON.parse(raw);
    const item =
      data?.type === "FeatureCollection" && data.features?.length === 1 ? data.features[0] : data;
    const geometry = item?.type === "Feature" ? item.geometry : item;
    if (!["Polygon", "MultiPolygon"].includes(geometry?.type)) throw new Error();
    shape = json.readGeometry(geometry);
  }
  if (!(shape instanceof Polygon || shape instanceof MultiPolygon)) throw new Error();
  const parts = shape instanceof Polygon ? [shape.getCoordinates()] : shape.getCoordinates();
  let count = 0;
  if (!parts.length) throw new Error();
  const polygons = parts.map((part) => {
    if (!part.length) throw new Error();
    return part.map((ring) => {
      const end = ring[ring.length - 1];
      if (ring.length < 4 || ring[0][0] !== end[0] || ring[0][1] !== end[1]) throw new Error();
      return ring.map(([x, y]) => {
        if (
          ++count > 10000 ||
          !Number.isFinite(x) ||
          !Number.isFinite(y) ||
          Math.abs(x) > 180 ||
          Math.abs(y) > 85
        )
          throw new Error();
        return fromLonLat([x, y]);
      });
    });
  });
  const geometry = new MultiPolygon(polygons);
  if (!(getArea(geometry) > 0)) throw new Error();
  return geometry;
}

export async function boundaries(path: string, province: string, signal: AbortSignal) {
  const params = new URLSearchParams({ view: "current", limit: "20" });
  if (province) params.set("province", province);
  const rows: Feature[] = [];
  for (;;) {
    const page = await api<Page>(path + "?" + params, undefined, undefined, signal);
    if (page.type !== "FeatureCollection") throw new Error();
    for (const raw of page.features) {
      const props = raw.properties;
      if (props.state !== "approved" || (province && props.province !== province)) continue;
      const feature = json.readFeature(raw, projection) as Feature;
      const geom = feature.getGeometry();
      if (!(geom instanceof Polygon || geom instanceof MultiPolygon)) throw new Error();
      feature.set("row", { ...props, id: raw.id });
      rows.push(feature);
    }
    if (page.nextBefore == null) return rows;
    if (
      !Number.isSafeInteger(page.nextBefore) ||
      (params.has("before") && page.nextBefore >= Number(params.get("before")))
    )
      throw new Error();
    params.set("before", String(page.nextBefore));
  }
}

function outline(color: string, width: number, fill?: string, lineDash?: number[]) {
  return [
    new Style({ stroke: new Stroke({ color: "#fff", width: width + 2.5, lineDash }) }),
    new Style({
      stroke: new Stroke({ color, width, lineDash }),
      fill: new Fill({ color: fill ?? "transparent" }),
    }),
  ];
}
const estateStyle = outline("#12543d", 4);
const blockStyle = outline("#126eac", 2, "#1d94ce24");
const focusStyle = outline("#ab4203", 4, "#ffb11c42");
focusStyle.forEach((style) => style.setZIndex(5));
const sketchStyle = outline("#813ab6", 3, "#aa65dc33", [8, 6]);

function caption(text: string, inverted = false) {
  return new Text({
    text,
    font: "bold 13px sans-serif",
    overflow: true,
    fill: new Fill({ color: inverted ? "#fff" : "#082e23" }),
    stroke: new Stroke({ color: inverted ? "#12543d" : "#fff", width: 3 }),
  });
}

export function mountMap(
  target: HTMLElement,
  events: Events,
  initial: typeof defaults,
  province: string,
) {
  const frame = transformExtent(mapFrame(province), "EPSG:4326", "EPSG:3857");
  const source = new VectorSource<Feature>({ wrapX: false });
  const pins = new VectorSource<Feature<Point>>({ wrapX: false });
  const groups = new Cluster({ source: pins, distance: 48, wrapX: false });
  const sketch = new VectorSource<Feature>({ wrapX: false });
  const base = new OSM({ wrapX: false });
  base.on("tileloaderror", events.tilesFailed);
  const view = new View({ enableRotation: false, minZoom: 2, maxZoom: 21 });
  let prefs = initial;
  let current: string | undefined;
  const polygons = new VectorLayer({
    source,
    declutter: true,
    style: (feature, resolution) => {
      const selected = feature.getId() === current;
      const estate = feature.get("featureType") === "estate";
      if (estate) return prefs.estates ? estateStyle : undefined;
      if (!selected && !prefs.blocks) return;
      const styles = selected ? focusStyle : blockStyle;
      if (!prefs.labels || resolution > 20) return styles;
      return [...styles, new Style({ text: caption(feature.get("code")) })];
    },
  });
  const markers = new VectorLayer({
    source: groups,
    maxZoom: 12,
    visible: prefs.estates,
    style: (feature) => {
      const size = feature.get("features").length;
      return new Style({
        image: new Circle({
          radius: size > 1 ? 18 : 12,
          fill: new Fill({ color: "#12543d" }),
          stroke: new Stroke({ color: "#fff", width: 3 }),
        }),
        text: size > 1 ? caption(String(size), true) : undefined,
      });
    },
  });
  const map = new Map({
    target,
    view,
    controls: [new ScaleLine({ minWidth: 52 })],
    layers: [
      new TileLayer({ source: base }),
      polygons,
      markers,
      new VectorLayer({ source: sketch, style: sketchStyle }),
    ],
  });
  const duration = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180);
  function fit(extent: Extent, animate = true) {
    view.cancelAnimations();
    const padding = extent === frame ? [30, 12, 30, 12] : [45, 58, 45, 58];
    view.fit(extent, { padding, maxZoom: 18, duration: animate ? duration() : 0 });
  }
  function visible() {
    const extent = view.calculateExtent(map.getSize());
    const rows: Boundary[] = [];
    source.forEachFeatureIntersectingExtent(extent, (f) => {
      if (f.get("featureType") === "block") rows.push(f.get("row"));
    });
    events.visible(rows.sort((a, b) => a.code.localeCompare(b.code)));
  }
  function select(row: Boundary | null) {
    current = row?.id;
    polygons.changed();
    events.selected(row);
    if (row) fit(source.getFeatureById(row.id)!.getGeometry()!.getExtent());
  }
  function home(animate = true) {
    select(null);
    const extent = source.getExtent();
    fit(extent && !isEmpty(extent) ? extent : frame, animate);
  }
  home(false);
  map.on("moveend", visible);
  let draw: Draw | undefined;
  let modify: Modify | undefined;
  let measuring = false;
  map.on("singleclick", (event) => {
    if (measuring) return;
    const hits = map.getFeaturesAtPixel(event.pixel, { hitTolerance: 5 });
    const hit =
      hits.find((f) => f.get("features")) ??
      hits.find((f) => f.get("featureType") === "block") ??
      hits[0];
    if (!hit) return select(null);
    const cluster: Feature[] | undefined = hit.get("features");
    if (cluster) {
      const bounds = createEmpty();
      for (const point of cluster) extend(bounds, point.get("bounds"));
      fit(bounds);
    } else if (hit.get("featureType") === "estate") {
      fit(hit.getGeometry()!.getExtent());
    } else if (hit.get("row")) select(hit.get("row"));
  });
  let timer = 0;
  function stopPress() {
    window.clearTimeout(timer);
  }
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  target.addEventListener(
    "pointerdown",
    (event) => {
      stopPress();
      if (measuring || !event.isPrimary) return;
      const [lon, lat] = toLonLat(map.getEventCoordinate(event));
      timer = window.setTimeout(
        () => events.coordinate(lat.toFixed(6) + ", " + lon.toFixed(6)),
        600,
      );
    },
    options,
  );
  window.addEventListener("pointerup", stopPress, options);
  window.addEventListener("pointercancel", stopPress, options);
  map.on("pointerdrag", stopPress);

  function edit(feature: Feature) {
    sketch.addFeature(feature);
    function measure() {
      const shape = feature.getGeometry()!;
      events.reading({ length: getLength(shape), area: getArea(shape) });
    }
    measure();
    modify = new Modify({ source: sketch });
    modify.on("modifyend", measure);
    map.addInteraction(modify);
  }
  function tool(kind: Tool | null) {
    if (draw) map.removeInteraction(draw);
    if (modify) map.removeInteraction(modify);
    draw = modify = undefined;
    sketch.clear();
    events.canFinish(false);
    events.reading(null);
    measuring = !!kind;
    if (!kind) return;
    select(null);
    const interaction = new Draw({
      type: kind === "length" ? "LineString" : "Polygon",
      stopClick: true,
    });
    draw = interaction;
    interaction.on("drawstart", ({ feature }) => {
      const g = feature.getGeometry();
      // The cursor adds a floating vertex. Polygons also include a closing point.
      g?.on("change", () => {
        if (g instanceof LineString) events.canFinish(g.getCoordinates().length >= 3);
        if (g instanceof Polygon) events.canFinish((g.getCoordinates()[0]?.length ?? 0) >= 5);
      });
    });
    interaction.on("drawabort", () => events.canFinish(false));
    interaction.on("drawend", ({ feature }) => {
      map.removeInteraction(interaction);
      draw = undefined;
      edit(feature);
    });
    map.addInteraction(draw);
  }
  return {
    map,
    populate(features: Feature[]) {
      source.addFeatures(features);
      for (const feature of features) {
        if (feature.get("featureType") !== "estate") continue;
        const shape = feature.getGeometry() as Polygon | MultiPolygon;
        const polygon = shape instanceof Polygon ? shape : shape.getPolygon(0);
        if (!polygon) continue;
        const pin = new Feature(new Point(polygon.getInteriorPoint().getCoordinates().slice(0, 2)));
        pin.set("bounds", shape.getExtent());
        pins.addFeature(pin);
      }
      // The initial frame already covers an empty result. Preserve any pan while loading.
      if (features.length) home(false);
      visible();
    },
    layers(next: typeof defaults) {
      prefs = next;
      markers.setVisible(next.estates);
      polygons.changed();
    },
    tool,
    home,
    select,
    preview(geometry: MultiPolygon) {
      tool(null);
      measuring = true;
      edit(new Feature(geometry));
      fit(geometry.getExtent());
    },
    zoom(delta: number) {
      view.animate({ zoom: view.getZoom()! + delta, duration: duration() });
    },
    undo() {
      draw?.removeLastPoint();
    },
    finish() {
      draw?.finishDrawing();
    },
    geometry() {
      return json.writeGeometryObject(sketch.getFeatures()[0].getGeometry()!, projection);
    },
    dispose() {
      stopPress();
      listeners.abort();
      groups.setSource(null);
      map.dispose();
    },
  };
}
