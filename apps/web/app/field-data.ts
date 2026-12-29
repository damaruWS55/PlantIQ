// Province codes follow the BPS statistical reference. Names retain their official spelling.
export const provinces = {
  "11": "Aceh",
  "12": "Sumatera Utara",
  "13": "Sumatera Barat",
  "14": "Riau",
  "15": "Jambi",
  "16": "Sumatera Selatan",
  "17": "Bengkulu",
  "18": "Lampung",
  "19": "Kepulauan Bangka Belitung",
  "21": "Kepulauan Riau",
  "31": "DKI Jakarta",
  "32": "Jawa Barat",
  "33": "Jawa Tengah",
  "34": "DI Yogyakarta",
  "35": "Jawa Timur",
  "36": "Banten",
  "51": "Bali",
  "52": "Nusa Tenggara Barat",
  "53": "Nusa Tenggara Timur",
  "61": "Kalimantan Barat",
  "62": "Kalimantan Tengah",
  "63": "Kalimantan Selatan",
  "64": "Kalimantan Timur",
  "65": "Kalimantan Utara",
  "71": "Sulawesi Utara",
  "72": "Sulawesi Tengah",
  "73": "Sulawesi Selatan",
  "74": "Sulawesi Tenggara",
  "75": "Gorontalo",
  "76": "Sulawesi Barat",
  "81": "Maluku",
  "82": "Maluku Utara",
  "91": "Papua Barat",
  "92": "Papua Barat Daya",
  "94": "Papua",
  "95": "Papua Selatan",
  "96": "Papua Tengah",
  "97": "Papua Pegunungan",
} as const;

export const alertKinds = ["vegetation", "weather", "land"] as const;
export const priorities = ["high", "medium", "low"] as const;

export type FieldBlock = {
  id: string;
  province: keyof typeof provinces;
  estate: string;
  area: number;
  slope: number;
  cover: "cultivated" | "mixedCover";
  data: "sampleReady" | "samplePartial";
};

export type FieldAlert = {
  id: string;
  block: string;
  kind: (typeof alertKinds)[number];
  priority: (typeof priorities)[number];
  time: string;
};

// These portfolios are fictional and contain no farm coordinates, imagery or measurements.
const lampung: FieldBlock[] = [
  {
    id: "LPG-01",
    province: "18",
    estate: "LPG",
    area: 24.6,
    slope: 8,
    cover: "cultivated",
    data: "sampleReady",
  },
  {
    id: "LPG-02",
    province: "18",
    estate: "LPG",
    area: 16.2,
    slope: 13,
    cover: "mixedCover",
    data: "samplePartial",
  },
  {
    id: "RIA-01",
    province: "14",
    estate: "RIA",
    area: 37,
    slope: 4,
    cover: "cultivated",
    data: "sampleReady",
  },
  {
    id: "KLB-01",
    province: "61",
    estate: "KLB",
    area: 33.5,
    slope: 17,
    cover: "mixedCover",
    data: "samplePartial",
  },
  {
    id: "SLB-01",
    province: "76",
    estate: "SLB",
    area: 28.5,
    slope: 9,
    cover: "cultivated",
    data: "sampleReady",
  },
];
const bengkulu: FieldBlock[] = [
  {
    id: "BKL-01",
    province: "17",
    estate: "BKL",
    area: 21.4,
    slope: 6,
    cover: "cultivated",
    data: "sampleReady",
  },
  {
    id: "BKL-02",
    province: "17",
    estate: "BKL",
    area: 12.8,
    slope: 14,
    cover: "mixedCover",
    data: "samplePartial",
  },
  {
    id: "PBD-01",
    province: "92",
    estate: "PBD",
    area: 46.3,
    slope: 10,
    cover: "mixedCover",
    data: "samplePartial",
  },
];

export function demoPortfolio(organization: string) {
  const blocks = organization === "Lampung" ? lampung : organization === "Bengkulu" ? bengkulu : [];
  const alerts: FieldAlert[] =
    organization === "Lampung"
      ? [
          {
            id: "V-01",
            block: "LPG-01",
            kind: "vegetation",
            priority: "high",
            time: "2026-12-26T09:00:00+07:00",
          },
          {
            id: "L-01",
            block: "KLB-01",
            kind: "land",
            priority: "high",
            time: "2026-12-27T08:00:00+07:00",
          },
          {
            id: "W-01",
            block: "RIA-01",
            kind: "weather",
            priority: "medium",
            time: "2026-12-28T11:00:00+07:00",
          },
          {
            id: "W-02",
            block: "LPG-02",
            kind: "weather",
            priority: "low",
            time: "2026-12-25T11:00:00+07:00",
          },
          {
            id: "V-02",
            block: "SLB-01",
            kind: "vegetation",
            priority: "medium",
            time: "2026-12-24T14:00:00+07:00",
          },
        ]
      : organization === "Bengkulu"
        ? [
            {
              id: "L-02",
              block: "PBD-01",
              kind: "land",
              priority: "medium",
              time: "2026-12-28T09:30:00+07:00",
            },
          ]
        : [];
  alerts.sort(
    (a, b) =>
      priorities.indexOf(a.priority) - priorities.indexOf(b.priority) ||
      b.time.localeCompare(a.time),
  );
  return { blocks, alerts };
}
