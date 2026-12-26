import fs from "node:fs";
import path from "node:path";

// Load .env if HIRA_API_KEY is not already set in process.env
let key = process.env.HIRA_API_KEY?.trim();
if (!key && fs.existsSync(".env")) {
  const envText = fs.readFileSync(".env", "utf8");
  const m = envText.match(/^HIRA_API_KEY=(.+)$/m);
  if (m) key = m[1].trim().replace(/^["']|["']$/g, "");
}
if (!key) {
  console.error("HIRA_API_KEY is required in environment or .env");
  process.exit(1);
}

const encodedKey = key.includes("%") ? key : encodeURIComponent(key);
const BASE =
  "https://apis.data.go.kr/B551182/nonPaymentDamtInfoService/getNonPaymentItemHospList";

const ITEMS = [
  {
    code: "H1100",
    label: "치과임플란트",
    categoryName: "임플란트",
    relatedSlugs: [
      "health-implant-best-general",
      "health-implant-best-general-2",
      "dental-network-brands-affordable",
    ],
  },
  {
    code: "L1100",
    label: "광중합형 복합레진 충전",
    categoryName: "치과",
    relatedSlugs: [
      "dental-network-brands-affordable",
      "health-dental-best-laminate",
    ],
  },
  {
    code: "O0100",
    label: "골드크라운(금니)",
    categoryName: "치과",
    relatedSlugs: [
      "dental-network-brands-affordable",
      "health-dental-best-laminate",
    ],
  },
];

function median(sorted) {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

async function main() {
  const results = [];
  let totalHospitals = 0;

  for (const item of ITEMS) {
    const res = await fetch(
      `${BASE}?serviceKey=${encodedKey}&pageNo=1&numOfRows=500&itemCd=${item.code}&_type=json`,
      { signal: AbortSignal.timeout(30_000) }
    );
    if (!res.ok) throw new Error(`HIRA HTTP ${res.status} for ${item.code}`);
    const json = await res.json();
    const raw = json.response?.body?.items?.item;
    const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
    const totalCount = Number(json.response?.body?.totalCount ?? list.length);
    totalHospitals += totalCount;

    const normalized = list
      .map((it) => ({
        yadmNm: String(it.yadmNm ?? ""),
        clCdNm: String(it.clCdNm ?? ""),
        sidoCdNm: String(it.sidoCdNm ?? ""),
        sgguCdNm: String(it.sgguCdNm ?? ""),
        minPrc: Number(it.prcMin ?? it.itmPrcMin ?? 0),
        maxPrc: Number(it.prcMax ?? it.itmPrcMax ?? 0),
        url: String(it.url ?? ""),
      }))
      .filter((it) => it.minPrc > 0 && it.maxPrc > 0);

    const mins = normalized.map((i) => i.minPrc).sort((a, b) => a - b);
    const maxs = normalized.map((i) => i.maxPrc).sort((a, b) => a - b);

    const lowestHospitals = [...normalized]
      .sort((a, b) => a.minPrc - b.minPrc)
      .slice(0, 5);
    const highestHospitals = [...normalized]
      .sort((a, b) => b.maxPrc - a.maxPrc)
      .slice(0, 5);

    const minVal = mins[0] ?? 0;
    const maxVal = maxs[maxs.length - 1] ?? 0;

    results.push({
      code: item.code,
      label: item.label,
      categoryName: item.categoryName,
      relatedSlugs: item.relatedSlugs,
      hospitalCount: totalCount,
      sampledCount: normalized.length,
      minPrice: minVal,
      medianMinPrice: median(mins),
      medianMaxPrice: median(maxs),
      maxPrice: maxVal,
      spreadRatio: minVal > 0 ? Number((maxVal / minVal).toFixed(1)) : 0,
      sortedMinPrices: mins,
      sortedMaxPrices: maxs,
      lowestHospitals,
      highestHospitals,
    });
  }

  const outPath = path.resolve("src/data/hira-benchmark.json");
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        fetchedAt: new Date().toISOString().slice(0, 10),
        source: "건강보험심사평가원 비급여 진료비 정보조회서비스 (getNonPaymentItemHospList)",
        totalHospitals,
        items: results,
      },
      null,
      2
    ) + "\n"
  );
  console.log(`Saved ${outPath} (totalHospitals=${totalHospitals})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
