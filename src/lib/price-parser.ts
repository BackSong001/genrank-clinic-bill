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
