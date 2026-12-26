import measuredRaw from "@/data/genrank-measured.json";
import { CHEAP_REGEX, DISCLOSURE_REGEX, PRICE_REGEX } from "./price-parser";
import type {
  MeasuredDataset,
  MeasuredQuestion,
  MeasuredResponse,
} from "./types";

const BASE_URL = "https://www.genrank.com/api/v2";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

interface CacheEntry<T> {
  data: T;
  etag?: string;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

export function getMeasuredDataset(): MeasuredDataset {
  return measuredRaw as unknown as MeasuredDataset;
}

export function getMeasuredQuestion(slug: string): MeasuredQuestion | null {
  const ds = getMeasuredDataset();
  return ds.questions.find((q) => q.slug === slug) ?? null;
}

interface RawGenRankResponse {
  model_id: string;
  status: string;
  response_text: string | null;
  entities?: { name: string; rank: number | null; slug?: string | null }[];
  citations?: { domain: string; url: string }[];
}

interface RawGenRankQuestionResult {
  week_start: string;
  question: { slug: string; text: string };
  responses: RawGenRankResponse[];
}

export interface LatestRunStatus {
  latestWeek: string;
  measuredWeek: string;
  hasNewWeek: boolean;
  checkedVia: "live" | "cache" | "snapshot";
}

interface RawRunsResponse {
  runs?: { week_start?: string; status?: string }[];
  latest_week?: string;
}

/**
 * Check GET /api/v2/runs?language=ko (6h TTL + ETag) to detect new GenRank measurement weeks.
 */
export async function fetchLatestRunWeek(): Promise<LatestRunStatus> {
  const ds = getMeasuredDataset();
  const measuredWeek = ds.summary.measuredWeek;
  const key = process.env.GENRANKAPI_KEY?.trim();
  if (!key) {
    return {
      latestWeek: measuredWeek,
      measuredWeek,
      hasNewWeek: false,
      checkedVia: "snapshot",
    };
  }

  const path = "/runs?language=ko";
  const now = Date.now();
  const cached = cache.get(path) as CacheEntry<string> | undefined;
  if (cached && cached.expiresAt > now) {
    return {
      latestWeek: cached.data,
      measuredWeek,
      hasNewWeek: cached.data > measuredWeek,
      checkedVia: "cache",
    };
  }

  const headers: Record<string, string> = { Authorization: `Bearer ${key}` };
  if (cached?.etag) headers["If-None-Match"] = cached.etag;

  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      headers,
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });

    if (res.status === 304 && cached) {
      cached.expiresAt = now + CACHE_TTL_MS;
      return {
        latestWeek: cached.data,
        measuredWeek,
        hasNewWeek: cached.data > measuredWeek,
        checkedVia: "cache",
      };
    }

    if (!res.ok) {
      return {
        latestWeek: cached?.data ?? measuredWeek,
        measuredWeek,
        hasNewWeek: (cached?.data ?? measuredWeek) > measuredWeek,
        checkedVia: "snapshot",
      };
    }

    const raw = (await res.json()) as RawRunsResponse;
    const latest =
      raw.latest_week ||
      (raw.runs ?? [])
        .map((r) => r.week_start ?? "")
        .filter((w) => /^\d{4}-\d{2}-\d{2}$/.test(w))
        .sort()
        .pop() ||
      measuredWeek;

    cache.set(path, {
      data: latest,
      etag: res.headers.get("etag") ?? undefined,
      expiresAt: now + CACHE_TTL_MS,
    });

    return {
      latestWeek: latest,
      measuredWeek,
      hasNewWeek: latest > measuredWeek,
      checkedVia: "live",
    };
  } catch {
    return {
      latestWeek: cached?.data ?? measuredWeek,
      measuredWeek,
      hasNewWeek: (cached?.data ?? measuredWeek) > measuredWeek,
      checkedVia: "snapshot",
    };
  }
}

/**
 * Fetch fresh GenRank.com API v2 results with ETag + 6h TTL cache and automatic
 * weekly invalidation when GET /runs reports a newer week_start.
 */
export async function fetchLiveQuestion(
  slug: string
): Promise<{
  question: MeasuredQuestion | null;
  cacheStatus: "live" | "cache" | "snapshot";
  error?: string;
}> {
  const fallback = getMeasuredQuestion(slug);
  const key = process.env.GENRANKAPI_KEY?.trim();
  if (!key) {
    return { question: fallback, cacheStatus: "snapshot" };
  }

  const runStatus = await fetchLatestRunWeek();
  const path = `/questions/${encodeURIComponent(slug)}/results?language=ko`;
  const now = Date.now();
  const cached = cache.get(path) as CacheEntry<MeasuredQuestion> | undefined;
  if (
    cached &&
    cached.expiresAt > now &&
    cached.data.weekStart >= runStatus.latestWeek
  ) {
    return { question: cached.data, cacheStatus: "cache" };
  }

  const headers: Record<string, string> = { Authorization: `Bearer ${key}` };
  if (cached?.etag) headers["If-None-Match"] = cached.etag;

  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      headers,
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });

    if (res.status === 304 && cached) {
      cached.expiresAt = now + CACHE_TTL_MS;
      return { question: cached.data, cacheStatus: "cache" };
    }

    if (!res.ok) {
      return {
        question: fallback,
        cacheStatus: "snapshot",
        error:
          res.status === 429
            ? "GenRank API 요청 한도를 초과해 저장된 측정 데이터를 보여 줍니다."
            : `GenRank API 오류(${res.status})로 저장된 측정 데이터를 보여 줍니다.`,
      };
    }

    const raw = (await res.json()) as RawGenRankQuestionResult;
    const valid = (raw.responses ?? []).filter(
      (r) => r.status === "ok" && r.response_text
    );

    let priceCount = 0;
    let cheapCount = 0;
    let cheapNoPriceCount = 0;
    let hiraCount = 0;

    const responses: MeasuredResponse[] = valid.map((r) => {
      const text = r.response_text ?? "";
      const priceMentions = text.match(PRICE_REGEX) ?? [];
      const cheapKeywords = [...new Set(text.match(CHEAP_REGEX) ?? [])];
      const hiraKeywords = [...new Set(text.match(DISCLOSURE_REGEX) ?? [])];
      const hasPrice = priceMentions.length > 0;
      const hasCheap = cheapKeywords.length > 0;
      const hasHira = hiraKeywords.length > 0;
      if (hasPrice) priceCount++;
      if (hasCheap) {
        cheapCount++;
        if (!hasPrice) cheapNoPriceCount++;
      }
      if (hasHira) hiraCount++;

      return {
        modelId: r.model_id,
        hasPrice,
        priceMentions: priceMentions.slice(0, 6),
        hasCheap,
        cheapKeywords: cheapKeywords.slice(0, 4),
        hasHira,
        hiraKeywords: hiraKeywords.slice(0, 4),
        entities: [...(r.entities ?? [])]
          .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
          .slice(0, 5)
          .map((e) => ({ name: e.name, rank: e.rank, slug: e.slug })),
        citations: (r.citations ?? []).slice(0, 4).map((c) => ({
          domain: c.domain,
          url: c.url,
        })),
        excerpt: text.replace(/\s+/g, " ").trim().slice(0, 260),
      };
    });

    const parsed: MeasuredQuestion = {
      slug: raw.question.slug,
      text: raw.question.text,
      categoryKey: fallback?.categoryKey ?? "services-health-dental",
      categoryName: fallback?.categoryName ?? "치과·병원",
      weekStart: raw.week_start,
      responseCount: valid.length,
      priceCount,
      cheapCount,
      cheapNoPriceCount,
      hiraCount,
      responses,
    };

    cache.set(path, {
      data: parsed,
      etag: res.headers.get("etag") ?? undefined,
      expiresAt: now + CACHE_TTL_MS,
    });
    return { question: parsed, cacheStatus: "live" };
  } catch (err) {
    const isTimeout = err instanceof DOMException && err.name === "TimeoutError";
    return {
      question: fallback,
      cacheStatus: "snapshot",
      error: isTimeout
        ? "GenRank API 응답이 10초를 넘어 저장된 측정 데이터를 보여 줍니다."
        : "네트워크 오류로 저장된 측정 데이터를 보여 줍니다.",
    };
  }
}
