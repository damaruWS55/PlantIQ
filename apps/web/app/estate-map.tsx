import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight, Layers3, Maximize, Minus, Plus } from "lucide-react";
import { provinces, type FieldBlock } from "./field-data";
import {
  colors,
  covers,
  layers,
  type Layer,
  type LegendStyles,
  type Legend,
  type Style,
} from "./legend";

const roads = {
  farmRoad: "M26 151 L96 151 L198 149 L300 150 L374 151",
  asphaltRoad: "M26 0 V177",
  mainRoad: "M0 177 H400",
  crossRoad: "M374 0 V190",
} satisfies Partial<Record<Layer, string>>;
const roadTypes = Object.keys(roads) as (keyof typeof roads)[];
function LayerLine({ type, path }: { type: Layer; path: string }) {
  return (
    <g data-layer={type}>
      <path d={path} />
      {(type === "mainRoad" || type === "crossRoad") && <path className="road-center" d={path} />}
    </g>
  );
}

type PlanProps = {
  styles: LegendStyles;
  hidden?: Layer[];
  parcels: FieldBlock[];
  area: (amount: number) => string;
  onBlock?: (id: string) => void;
};

export function ParcelPlan({ parcels, area, onBlock, styles, hidden = [] }: PlanProps) {
  const t = useTranslations();
  return (
    <span className="parcel-plan" data-estate={parcels[0].estate}>
      <svg viewBox="0 0 400 190" preserveAspectRatio="none" aria-hidden>
        {Array.from({ length: 26 }, (_, i) => {
          const type = i % 5 === 0 ? "majorContour" : "minorContour";
          return hidden.includes(type) ? null : (
            <g key={i} transform={`translate(0 ${i * 8 - 4})`}>
              <LayerLine type={type} path="M0 0Q56 -17 112 1T216 4T306 -1T400 2" />
            </g>
          );
        })}
        {!hidden.includes("mapWater") && (
          <LayerLine type="mapWater" path="M0 34 Q57 25 104 32T199 26T312 26T400 19" />
        )}
        {onBlock &&
          roadTypes.map((type) =>
            hidden.includes(type) ? null : <LayerLine key={type} type={type} path={roads[type]} />,
          )}
      </svg>
      {onBlock &&
        roadTypes.map((type) =>
          hidden.includes(type) ? null : (
            <span aria-hidden key={type} className="road-label" data-road={type}>
              {t(type)}
            </span>
          ),
        )}
      {parcels.map((block, index) => {
        const cover = styles[block.id]?.cover ?? block.cover;
        const color = styles[block.id]?.color;
        const label = (
          <>
            <strong>{block.id}</strong>
            <span>{area(block.area)}</span>
            {onBlock && <span className="parcel-cover">{t(cover)}</span>}
          </>
        );
        return onBlock ? (
          <button
            type="button"
            className="parcel"
            data-cover={cover}
            data-color={color}
            key={block.id}
            data-index={index}
            aria-label={t("fieldName", { id: block.id }) + ", " + area(block.area)}
            onClick={() => onBlock(block.id)}
          >
            {label}
          </button>
        ) : (
          <span
            className="parcel"
            data-cover={cover}
            data-color={color}
            key={block.id}
            data-index={index}
          >
            {label}
          </span>
        );
      })}
    </span>
  );
}

export function EstateMap({
  parcels,
  area,
  onBlock,
  legend,
}: Omit<PlanProps, "styles" | "hidden"> & {
  onBlock: (id: string) => void;
  legend: Legend;
}) {
  const { styles, customize, toggle, reset, saved } = legend;
  const estate = parcels[0].estate;
  const hidden = legend.hidden[estate] ?? [];
  const t = useTranslations();
  const [zoom, setZoom] = useState(1);
  const viewport = useRef<HTMLDivElement>(null);
  function resize(next: number) {
    setZoom(next);
    requestAnimationFrame(() => {
      const el = viewport.current;
      if (el)
        el.scrollTo((el.scrollWidth - el.clientWidth) / 2, (el.scrollHeight - el.clientHeight) / 2);
    });
  }
  return (
    <div className="estate-map field-detail">
      <div className="estate-canvas">
        <div
          className="estate-viewport"
          ref={viewport}
          tabIndex={0}
          role="region"
          aria-label={t("fieldEstateName", { id: parcels[0].estate })}
        >
          <div style={{ width: zoom * 100 + "%", height: zoom * 100 + "%" }}>
            <ParcelPlan
              parcels={parcels}
              area={area}
              onBlock={onBlock}
              styles={styles}
              hidden={hidden}
            />
          </div>
        </div>
        <span className="map-north" aria-label={t("mapNorth")} role="img">
          <svg viewBox="0 0 20 22" width="18" height="20" aria-hidden>
            <path fill="currentColor" d="M10 1L19 21L10 16L1 21Z" />
          </svg>
          {t("northShort")}
        </span>
        <div className="map-zoom">
          <button
            type="button"
            aria-label={t("mapZoomIn")}
            disabled={zoom >= 3}
            onClick={() => resize(zoom + 0.5)}
          >
            <Plus size={19} />
          </button>
          <button
            type="button"
            aria-label={t("mapZoomOut")}
            disabled={zoom <= 1}
            onClick={() => resize(zoom - 0.5)}
          >
            <Minus size={19} />
          </button>
          <button type="button" aria-label={t("mapFit")} onClick={() => resize(1)}>
            <Maximize size={17} />
          </button>
        </div>
      </div>
      <aside className="map-legend" aria-label={t("mapLegend")}>
        <h2>
          <Layers3 size={20} aria-hidden />
          {t("mapLegend")}
        </h2>
        <p>{provinces[parcels[0].province]}</p>
        <h3>{t("mapVegetation")}</h3>
        {parcels.map((block, index) => {
          const cover = styles[block.id]?.cover ?? block.cover;
          const color = styles[block.id]?.color ?? "autoColor";
          return (
            <div
              key={block.id}
              className="legend-block"
              data-index={index}
              data-cover={cover}
              data-color={color}
            >
              <button type="button" onClick={() => onBlock(block.id)}>
                <strong>{block.id}</strong>
                <small>{area(block.area)}</small>
                <ChevronRight size={17} aria-hidden />
              </button>
              <div className="legend-style">
                <span className="legend-swatch" title={t("mapColor", { id: block.id })}>
                  <select
                    aria-label={t("mapColor", { id: block.id })}
                    value={color}
                    onChange={(e) =>
                      customize(block.id, { color: e.target.value as Style["color"] })
                    }
                  >
                    {colors.map((key) => (
                      <option key={key} value={key}>
                        {t(key)}
                      </option>
                    ))}
                  </select>
                </span>
                <select
                  aria-label={t("mapCrop", { id: block.id })}
                  value={cover}
                  onChange={(e) => customize(block.id, { cover: e.target.value as Style["cover"] })}
                >
                  {covers.map((key) => (
                    <option key={key} value={key}>
                      {t(key)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          );
        })}
        {layers.map((type) => (
          <label key={type}>
            <input
              type="checkbox"
              checked={!hidden.includes(type)}
              onChange={() => toggle(estate, type)}
            />
            <svg width="34" height="16" viewBox="0 0 34 16" aria-hidden>
              <LayerLine type={type} path="M0 8H34" />
            </svg>
            {t(type)}
          </label>
        ))}
        <button type="button" className="legend-reset" onClick={() => reset(estate)}>
          {t("mapReset")}
        </button>
        <small role="status">{t(saved ? "mapLocal" : "mapTemporary")}</small>
      </aside>
    </div>
  );
}
