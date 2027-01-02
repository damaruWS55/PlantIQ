import type { provinces } from "./field-data";

// Approximate camera frames only, in west, south, east, north order (EPSG:4326).
// Matched by name because source codes repeat in Papua. See docs/phases/phase-4.md.
const frames = {
  "11": [95.03, 2.03, 98.29, 5.91], // Aceh
  "12": [97.05, -0.64, 100.44, 4.3], // Sumatera Utara
  "13": [98.59, -3.5, 101.89, 0.91], // Sumatera Barat
  "14": [100.05, -1.13, 103.82, 2.55], // Riau
  "15": [101.13, -2.77, 104.5, -0.73], // Jambi
  "16": [102.06, -4.93, 106.1, -1.62], // Sumatera Selatan
  "17": [101.02, -5.51, 103.8, -2.28], // Bengkulu
  "18": [103.59, -6.17, 105.92, -3.73], // Lampung
  "19": [105.1, -3.28, 108.3, -1.5], // Kepulauan Bangka Belitung
  "21": [103.31, -0.69, 109.12, 4.74], // Kepulauan Riau
  "31": [106.68, -6.38, 106.98, -6.08], // DKI Jakarta
  "32": [106.37, -7.83, 108.84, -5.92], // Jawa Barat
  "33": [108.55, -8.22, 111.7, -5.77], // Jawa Tengah
  "34": [110, -8.21, 110.84, -7.54], // DI Yogyakarta
  "35": [110.89, -8.79, 115.91, -5.42], // Jawa Timur
  "36": [105.12, -7.02, 106.78, -5.88], // Banten
  "51": [114.43, -8.85, 115.72, -8.06], // Bali
  "52": [115.82, -9.11, 119.33, -8.08], // Nusa Tenggara Barat
  "53": [118.92, -11.01, 125.2, -8.06], // Nusa Tenggara Timur
  "61": [108.69, -3.04, 114.21, 2.07], // Kalimantan Barat
  "62": [110.73, -3.55, 115.85, 0.78], // Kalimantan Tengah
  "63": [114.34, -4.84, 116.56, -1.31], // Kalimantan Selatan
  "64": [113.83, -2.41, 118.99, 2.57], // Kalimantan Timur
  "65": [114.56, 1.11, 117.99, 4.4], // Kalimantan Utara
  "71": [123.11, 0.3, 127.15, 4.78], // Sulawesi Utara
  "72": [119.42, -3.64, 124.04, 1.36], // Sulawesi Tengah
  "73": [117.65, -7.43, 121.84, -1.94], // Sulawesi Selatan
  "74": [120.86, -6.22, 124.09, -2.77], // Sulawesi Tenggara
  "75": [121.16, 0.3, 123.55, 1.04], // Gorontalo
  "76": [118.75, -3.57, 119.88, -0.84], // Sulawesi Barat
  "81": [125.72, -8.35, 134.91, -2.77], // Maluku
  "82": [124.28, -2.48, 129.93, 2.65], // Maluku Utara
  "91": [131.95, -4.26, 135.2, -0.71], // Papua Barat
  "92": [129.35, -2.29, 133.5, 0.04], // Papua Barat Daya
  "94": [134.79, -4.12, 141.01, -0.62], // Papua
  "95": [137.64, -9.13, 141.03, -4.56], // Papua Selatan
  "96": [134.58, -5.22, 138.36, -2.68], // Papua Tengah
  "97": [137.71, -5.35, 141.01, -2.92], // Papua Pegunungan
} satisfies Record<keyof typeof provinces, [number, number, number, number]>;

export function mapFrame(province: string) {
  return Object.hasOwn(frames, province)
    ? frames[province as keyof typeof frames]
    : [94, -11.5, 141.5, 6.5];
}
