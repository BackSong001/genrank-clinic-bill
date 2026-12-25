import type { HiraFeeItem, HiraSearchResponse } from "./types";

const HIRA_BASE =
  "https://apis.data.go.kr/B551182/nonPaymentDamtInfoService/getNonPaymentItemHospList";

export const HIRA_PORTAL_URL = "https://www.hira.or.kr/npay/index.do";

// Commonly searched sido codes on data.go.kr HIRA API
export const SIDO_OPTIONS = [
  { code: "", label: "전국" },
  { code: "110000", label: "서울" },
  { code: "210000", label: "부산" },
  { code: "220000", label: "인천" },
  { code: "230000", label: "대구" },
  { code: "240000", label: "광주" },
  { code: "250000", label: "대전" },
  { code: "260000", label: "울산" },
  { code: "310000", label: "경기" },
  { code: "390000", label: "제주" },
];

// Verified HIRA item codes from getNonPaymentItemCodeList
function resolveHiraItemCode(keyword: string): { code: string; label: string } {
  const k = keyword.trim();
  if (/충치|레진|복합레진/.test(k)) return { code: "L1100", label: "광중합형 복합레진 충전" };
  if (/크라운|금니|보철|골드/.test(k)) return { code: "O0100", label: "골드크라운(금니)" };
  return { code: "H1100", label: "치과임플란트" };
}

function extractRawKey(): string | null {
  const key = process.env.HIRA_API_KEY?.trim();
  if (!key || key === "your_data_go_kr_service_key_here") return null;
  return key;
}

function normalizeServiceKeyParam(raw: string): string {
  if (raw.includes("%")) return raw;
  return encodeURIComponent(raw);
}

/**
 * Query HIRA (건강보험심사평가원) Non-Payment Medical Fee Hospital List API.
 * Uses the verified `getNonPaymentItemHospList` endpoint with real item codes
 * (H1100 치과임플란트, L1100 광중합형 복합레진 충전, O0100 골드크라운).
 * Strictly reads HIRA_API_KEY from server environment variables.
 */
export async function searchHiraNonPayment(params: {
  keyword: string;
  hospitalName?: string;
  sidoCd?: string;
  numOfRows?: number;
}): Promise<HiraSearchResponse> {
  const key = extractRawKey();
  if (!key) {
    return {
      status: "missing_key",
      message:
        "서버에 HIRA_API_KEY(공공데이터포털 건강보험심사평가원 비급여진료비정보조회서비스)가 아직 설정되지 않았습니다. .env에 HIRA_API_KEY를 넣으면 병원별 실제 비급여 금액을 바로 조회합니다.",
      items: [],
      totalCount: 0,
      sourceUrl: HIRA_PORTAL_URL,
    };
  }

  const resolved = resolveHiraItemCode(params.keyword);
  const encodedKey = normalizeServiceKeyParam(key);
  const qs = new URLSearchParams({
    pageNo: "1",
    numOfRows: String(params.numOfRows ?? 25),
    itemCd: resolved.code,
    _type: "json",
  });
  if (params.sidoCd?.trim()) qs.set("sidoCd", params.sidoCd.trim());
  if (params.hospitalName?.trim()) qs.set("yadmNm", params.hospitalName.trim());

  const url = `${HIRA_BASE}?serviceKey=${encodedKey}&${qs.toString()}`;

  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });

    if (res.status === 429) {
      return {
        status: "error",
        message: "심평원 API 호출 한도(429)를 초과했습니다. 잠시 후 다시 조회해 주세요.",
        items: [],
        totalCount: 0,
        sourceUrl: HIRA_PORTAL_URL,
      };
    }

    if (!res.ok) {
      return {
        status: "error",
        message: `심평원 API 응답 오류(${res.status})가 발생했습니다. 인증키와 활용 승인 상태를 확인해 주세요.`,
        items: [],
        totalCount: 0,
        sourceUrl: HIRA_PORTAL_URL,
      };
    }

    const json = (await res.json()) as {
      response?: {
        header?: { resultCode?: string; resultMsg?: string };
        body?: {
          totalCount?: number;
          items?: { item?: HiraRawItem | HiraRawItem[] } | "";
        };
      };
    };

    const code = json.response?.header?.resultCode;
    if (code && code !== "00") {
      return {
        status: "error",
        message: `심평원 API 오류(${code}): ${json.response?.header?.resultMsg ?? "응답 확인 필요"}`,
        items: [],
        totalCount: 0,
        sourceUrl: HIRA_PORTAL_URL,
      };
    }

    const body = json.response?.body;
    const rawItems =
      body && body.items && typeof body.items === "object" ? body.items.item : undefined;
    const list = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];

    const items: HiraFeeItem[] = list.map((it) => ({
      yadmNm: String(it.yadmNm ?? ""),
      clCdNm: String(it.clCdNm ?? ""),
      sidoCdNm: String(it.sidoCdNm ?? ""),
      sgguCdNm: String(it.sgguCdNm ?? ""),
      addr: [it.sidoCdNm, it.sgguCdNm].filter(Boolean).join(" "),
      npayKorNm: String(it.divCd2Nm ?? resolved.label),
      minPrc: Number(it.prcMin ?? it.itmPrcMin ?? 0),
      maxPrc: Number(it.prcMax ?? it.itmPrcMax ?? 0),
      adtFrDd: String(it.invtDt ?? ""),
      url: String(it.url ?? ""),
    }));

    if (items.length === 0) {
      return {
        status: "empty",
        message: `${resolved.label}(${resolved.code}) 조건에 맞는 심평원 비급여 진료비 내역이 없습니다. 지역이나 병원명을 넓혀 다시 검색해 보세요.`,
        items: [],
        totalCount: 0,
        sourceUrl: HIRA_PORTAL_URL,
      };
    }

    return {
      status: "ok",
      items,
      totalCount: Number(body?.totalCount ?? items.length),
      sourceUrl: HIRA_PORTAL_URL,
    };
  } catch (err) {
    const isTimeout = err instanceof DOMException && err.name === "TimeoutError";
    return {
      status: "error",
      message: isTimeout
        ? "심평원 API 응답이 10초 이상 지연되었습니다. 잠시 후 다시 시도해 주세요."
        : "심평원 API 연결에 실패했습니다. 네트워크 상태를 확인하거나 아래 공식 포털을 직접 열어 주세요.",
      items: [],
      totalCount: 0,
      sourceUrl: HIRA_PORTAL_URL,
    };
  }
}

interface HiraRawItem {
  yadmNm?: string;
  clCdNm?: string;
  sidoCdNm?: string;
  sgguCdNm?: string;
  divCd2Nm?: string;
  prcMin?: number | string;
  prcMax?: number | string;
  itmPrcMin?: number | string;
  itmPrcMax?: number | string;
  invtDt?: string;
  url?: string;
}
