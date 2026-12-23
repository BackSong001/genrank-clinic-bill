export interface MeasuredEntity {
  name: string;
  rank: number | null;
  slug?: string | null;
}

export interface MeasuredCitation {
  domain: string;
  url: string;
}

export interface MeasuredResponse {
  modelId: string;
  hasPrice: boolean;
  priceMentions: string[];
  hasCheap: boolean;
  cheapKeywords: string[];
  hasHira: boolean;
  hiraKeywords: string[];
  entities: MeasuredEntity[];
  citations: MeasuredCitation[];
  excerpt: string;
}

export interface MeasuredQuestion {
  slug: string;
  text: string;
  categoryKey: string;
  categoryName: string;
  weekStart: string;
  responseCount: number;
  priceCount: number;
  cheapCount: number;
  cheapNoPriceCount: number;
  hiraCount: number;
  responses: MeasuredResponse[];
}

export interface MeasuredSummary {
  measuredWeek: string;
  categoryCount: number;
  questionCount: number;
  totalResponses: number;
  mentionsPriceCount: number;
  mentionsCheapCount: number;
  mentionsCheapWithoutPrice: number;
  mentionsHiraCount: number;
  priceSamples: {
    slug: string;
    model: string;
    amounts: string[];
  }[];
}

export interface MeasuredDataset {
  summary: MeasuredSummary;
  questions: MeasuredQuestion[];
}

export interface HiraFeeItem {
  yadmNm: string;       // 병원명
  clCdNm: string;       // 종별 (치과의원, 의원, 치과병원 등)
  sidoCdNm: string;     // 시도
  sgguCdNm: string;     // 시군구
  addr: string;         // 주소
  npayKorNm: string;    // 비급여 항목명
  minPrc: number;       // 최소 금액 (원)
  maxPrc: number;       // 최대 금액 (원)
  adtFrDd: string;      // 적용 시작일
  url: string;          // 병원 홈페이지 (있을 때)
}

export interface HiraSearchResponse {
  status: "ok" | "missing_key" | "empty" | "error";
  message?: string;
  items: HiraFeeItem[];
  totalCount: number;
  sourceUrl: string;
}
