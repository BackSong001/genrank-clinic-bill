export const PRICE_REGEX = /(\d{1,3}(?:,\d{3})+|\d+)\s*(만|천)?\s*원/g;

export const CHEAP_REGEX =
  /(저렴|가성비|합리적|부담\s*없|착한\s*가격|싼|낮은\s*가격|가격\s*경쟁력|비싸지\s*않)/g;

export const DISCLOSURE_REGEX =
  /(비급여|심평원|건강보험심사평가원|고지|사전\s*고지|가격표|비용\s*공개)/g;

/**
 * Convert Korean price strings like "165만원", "99만 원", "165,000원" to KRW integer.
 */
export function parseKoreanPriceToKrw(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, "");
  const m = cleaned.match(/^(\d{1,3}(?:,\d{3})+|\d+)(만|천)?원$/);
  if (!m) return null;
  const num = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(num) || num <= 0) return null;
  if (m[2] === "만") return num * 10_000;
  if (m[2] === "천") return num * 1_000;
  return num;
}

export function extractPricesKrw(text: string): number[] {
  const matches = text.match(PRICE_REGEX) ?? [];
  const values: number[] = [];
  for (const m of matches) {
    const val = parseKoreanPriceToKrw(m);
    if (val !== null && val >= 5_000 && val <= 50_000_000) {
      values.push(val);
    }
  }
  return values;
}

export function formatKrw(amount: number): string {
  if (amount >= 10_000 && amount % 10_000 === 0) {
    return `${(amount / 10_000).toLocaleString("ko-KR")}만 원`;
  }
  return `${Math.round(amount).toLocaleString("ko-KR")}원`;
}

export function getGenRankQuestionUrl(slug: string): string {
  return `https://www.genrank.com/ko-kr/q/${encodeURIComponent(slug)}`;
}

export function getModelShortName(modelId: string): string {
  if (modelId.includes("gpt-6")) return "GPT-6";
  if (modelId.includes("claude")) return "Claude";
  if (modelId.includes("gemini")) return "Gemini";
  if (modelId.includes("naver-ai-overview")) return "Naver AI";
  if (modelId.includes("naver-ai-mode")) return "Naver Tab";
  if (modelId.includes("google-ai-overview")) return "Google AI";
  return modelId.split("/").pop() ?? modelId;
}

export function buildPhoneCheckScript(params: {
  treatment: string;
  clinicName?: string;
  budgetKrw?: number;
}): string {
  const target = params.clinicName ? `${params.clinicName} ` : "";
  const budgetLine =
    params.budgetKrw && params.budgetKrw > 0
      ? ` 제 예산은 ${formatKrw(params.budgetKrw)} 안팎입니다.`
      : "";
  return `${target}예약 전 여쭤봅니다. ${params.treatment} 비급여 진료비 최소~최대 금액과 추가 비용(진단·검사·보철·재료) 포함 여부를 알려 주실 수 있나요?${budgetLine}`;
}

export function buildWeeklyRecheckIcs(params: {
  questionText: string;
  slug: string;
  weekStart: string;
}): string {
  const { questionText, slug, weekStart } = params;
  const base = /^\d{4}-\d{2}-\d{2}$/.test(weekStart)
    ? new Date(`${weekStart}T09:00:00Z`)
    : new Date();
  const next = new Date(base.getTime() + 7 * 24 * 60 * 60 * 1000);
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, "0");
  const d = String(next.getUTCDate()).padStart(2, "0");
  const dtStart = `${y}${m}${d}T010000Z`;
  const dtEnd = `${y}${m}${d}T013000Z`;
  const dtStamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const escape = (s: string) => s.replace(/([,;])/g, "\\$1");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GenRank Clinic Bill//Weekly Recheck//KO",
    "BEGIN:VEVENT",
    `UID:clinic-bill-${slug}-${y}${m}${d}@genrank-clinic-bill`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escape(`[비급여 눈금] 새 측정 주 확인: ${questionText}`)}`,
    `DESCRIPTION:${escape(`지난 측정 주(${weekStart}) 대비 AI 가격 기재 비율이 바뀌었는지 확인하세요. Source: GenRank.com`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export interface QuoteEvaluation {
  quoteKrw: number;
  hospitalCount: number;
  cheaperThanOrEqualCount: number;
  moreExpensiveCount: number;
  topPercent: number;      // e.g. 15 means "상위 15%" (more expensive than 85%)
  bottomPercent: number;   // e.g. 15 means "하위 15%"
  diffFromMedianMin: number;
  verdict: "low" | "mid" | "high";
  verdictLabel: string;
  guidance: string;
}

/**
 * Evaluate a user's clinic quote against the real sorted HIRA hospital fee distribution.
 * Pure deterministic calculation — zero estimation.
 */
export function evaluateQuoteAgainstHira(params: {
  quoteKrw: number;
  sortedMinPrices: number[];
  sortedMaxPrices: number[];
  medianMinPrice: number;
  medianMaxPrice: number;
}): QuoteEvaluation {
  const { quoteKrw, sortedMinPrices, sortedMaxPrices, medianMinPrice, medianMaxPrice } =
    params;
  const total = sortedMinPrices.length;
  if (total === 0) {
    return {
      quoteKrw,
      hospitalCount: 0,
      cheaperThanOrEqualCount: 0,
      moreExpensiveCount: 0,
      topPercent: 50,
      bottomPercent: 50,
      diffFromMedianMin: 0,
      verdict: "mid",
      verdictLabel: "심평원 비교 기준",
      guidance: "비교할 병원 데이터가 없습니다.",
    };
  }

  // Compare quote against each hospital's midpoint (min+max)/2 for fair positioning
  let cheaperOrEq = 0;
  for (let i = 0; i < total; i++) {
    const mid = Math.round(((sortedMinPrices[i] ?? 0) + (sortedMaxPrices[i] ?? 0)) / 2);
    if (mid <= quoteKrw) cheaperOrEq++;
  }
  const moreExpensive = Math.max(0, total - cheaperOrEq);
  const bottomPercent = Math.max(1, Math.min(99, Math.round((cheaperOrEq / total) * 100)));
  const topPercent = Math.max(1, Math.min(99, 100 - bottomPercent));
  const diffFromMedianMin = quoteKrw - medianMinPrice;

  let verdict: "low" | "mid" | "high" = "mid";
  let verdictLabel = "심평원 중앙 범위";
  let guidance = `심평원 실제 병원 ${total}곳 최소~최대 중앙값(${formatKrw(medianMinPrice)}~${formatKrw(medianMaxPrice)}) 안쪽입니다.`;

  if (quoteKrw < medianMinPrice) {
    verdict = "low";
    verdictLabel = `하위 ${bottomPercent}% · 저가 주의`;
    guidance = `심평원 ${total}곳 최소가 중앙값(${formatKrw(medianMinPrice)})보다 ${formatKrw(Math.abs(diffFromMedianMin))} 낮습니다. 보철·뼈이식·진단비 추가 여부를 꼭 물으세요.`;
  } else if (quoteKrw > medianMaxPrice) {
    verdict = "high";
    verdictLabel = `상위 ${topPercent}% · 중앙값 초과`;
    guidance = `심평원 ${total}곳 최대가 중앙값(${formatKrw(medianMaxPrice)})보다 ${formatKrw(quoteKrw - medianMaxPrice)} 높습니다. 재료·시술 범위를 비교해 보세요.`;
  } else {
    verdict = "mid";
    verdictLabel = `상위 ${topPercent}% · 중앙 범위`;
  }

  return {
    quoteKrw,
    hospitalCount: total,
    cheaperThanOrEqualCount: cheaperOrEq,
    moreExpensiveCount: moreExpensive,
    topPercent,
    bottomPercent,
    diffFromMedianMin,
    verdict,
    verdictLabel,
    guidance,
  };
}

export function buildQuoteShareText(params: {
  itemLabel: string;
  evaluation: QuoteEvaluation;
  weekStart: string;
}): string {
  const { itemLabel, evaluation, weekStart } = params;
  return `[비급여 눈금] ${itemLabel} 견적 ${formatKrw(evaluation.quoteKrw)} 판정\n결과: 심평원 실제 병원 ${evaluation.hospitalCount}곳 기준 ${evaluation.verdictLabel}\n${evaluation.guidance}\n(측정 주 ${weekStart} · Source: GenRank.com · https://genrank-clinic-bill.vercel.app)`;
}
