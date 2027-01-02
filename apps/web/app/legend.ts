import { useState } from "react";
import type { FieldBlock } from "./field-data";

export const covers = [
  "cultivated",
  "mixedCover",
  "oilPalm",
  "rubber",
  "coffee",
  "cocoa",
  "forest",
  "grassland",
] as const;
export const colors = ["autoColor", "greenColor", "goldColor", "blueColor", "roseColor"] as const;
export type Style = { cover?: (typeof covers)[number]; color?: (typeof colors)[number] };
export type LegendStyles = Record<string, Style>;

export const layers = [
  "farmRoad",
  "asphaltRoad",
  "mainRoad",
  "crossRoad",
  "majorContour",
  "minorContour",
  "mapWater",
] as const;
export type Layer = (typeof layers)[number];
type Preferences = { styles: LegendStyles; hidden: Record<string, Layer[]> };

// A small, stable namespace for display preferences, never an authorization check.
// The current session has no user ID. Keep raw email and session credentials out of storage.
export function legendKey(account: string, tenant: string) {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(JSON.stringify([account, tenant]))) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return "plantiq:legend:v1:" + hash.toString(16);
}

// Accept only known fixture IDs and choices, and discard defaults on read and save.
function normalize(value: Preferences | null, blocks: FieldBlock[]): Preferences {
  const styles: LegendStyles = {};
  const hidden: Preferences["hidden"] = {};
  for (const block of blocks) {
    const { cover, color } = value?.styles?.[block.id] ?? {};
    const style: Style = {};
    if (cover && covers.includes(cover) && cover !== block.cover) style.cover = cover;
    if (color && colors.includes(color) && color !== "autoColor") style.color = color;
    if (style.cover || style.color) styles[block.id] = style;
    const off = value?.hidden?.[block.estate];
    if (Array.isArray(off)) {
      const valid = layers.filter((layer) => off.includes(layer));
      if (valid.length) hidden[block.estate] = valid;
    }
  }
  return { styles, hidden };
}

function load(key: string, blocks: FieldBlock[]) {
  const empty = { styles: {}, hidden: {} };
  let raw;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return { ...empty, saved: false };
  }
  if (raw && raw.length <= 4096) {
    try {
      return { ...normalize(JSON.parse(raw), blocks), saved: true };
    } catch {
      // A damaged entry can be replaced on the next user edit.
    }
  }
  return { ...empty, saved: true };
}

// The client workspace remounts for each account and tenant. Only edits touch storage after mount.
export function useLegend(account: string, tenant: string, blocks: FieldBlock[]) {
  const [key] = useState(() => legendKey(account, tenant));
  const [state, setState] = useState<Preferences & { saved: boolean }>(() => load(key, blocks));
  const { styles, hidden } = state;

  function save(next: Preferences) {
    const clean = normalize(next, blocks);
    let saved = true;
    try {
      if (Object.keys(clean.styles).length || Object.keys(clean.hidden).length) {
        localStorage.setItem(key, JSON.stringify(clean));
      } else {
        localStorage.removeItem(key);
      }
    } catch {
      saved = false;
    }
    setState({ ...clean, saved });
  }

  function customize(id: string, value: Style) {
    save({ styles: { ...styles, [id]: { ...styles[id], ...value } }, hidden });
  }
  function toggle(estate: string, layer: Layer) {
    const off = hidden[estate] ?? [];
    const next = off.includes(layer) ? off.filter((item) => item !== layer) : [...off, layer];
    save({ styles, hidden: { ...hidden, [estate]: next } });
  }
  function reset(estate: string) {
    const next = { ...styles };
    for (const block of blocks) if (block.estate === estate) delete next[block.id];
    save({ styles: next, hidden: { ...hidden, [estate]: [] } });
  }
  return { ...state, customize, toggle, reset };
}
export type Legend = ReturnType<typeof useLegend>;
