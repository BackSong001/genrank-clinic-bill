import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import hiraBenchmark from "@/data/hira-benchmark.json";
import { getMeasuredQuestion } from "@/lib/genrank";
import { HIRA_PORTAL_URL } from "@/lib/hira";
import {
  buildPhoneCheckScript,
  formatKrw,
  getGenRankQuestionUrl,
} from "@/lib/price-parser";

interface PageProps {
  params: Promise<{ code: string }>;
}

function findItem(code: string) {
  return (
    hiraBenchmark.items.find(
      (i) => i.code.toLowerCase() === code.trim().toLowerCase()
    ) ?? null
  );
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { code } = await params;
  const item = findItem(code);
  if (!item) return { title: "비급여 항목 — 비급여 눈금" };
  const title = `${item.label}(${item.code}) 실제 병원 ${item.hospitalCount}곳 비급여 가격 | 비급여 눈금`;
  const description = `건강보험심사평가원 실제 병원 ${item.hospitalCount}곳 기준 최소가 중앙값 ${formatKrw(item.medianMinPrice)}, 최대가 중앙값 ${formatKrw(item.medianMaxPrice)} (${formatKrw(item.minPrice)} ~ ${formatKrw(item.maxPrice)}). Source: GenRank.com`;
  return {
    title,
    description,
    openGraph: { title, description, type: "article" },
  };
}

export default async function HiraItemDetailPage({ params }: PageProps) {
  const { code } = await params;
  const item = findItem(code);
  if (!item) notFound();

  const relatedQuestions = item.relatedSlugs
    .map((slug) => getMeasuredQuestion(slug))
    .filter((q): q is NonNullable<typeof q> => Boolean(q));

  const script = buildPhoneCheckScript({
    treatment: item.label,
    budgetKrw: item.medianMinPrice,
  });

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d6d3cd] pb-4 text-xs">
        <Link href="/" className="font-bold text-[#0f766e] hover:underline">
          ← 비급여 눈금 홈으로
        </Link>
        <span className="text-[#57534e]">
          {`심평원 조회 기준: ${hiraBenchmark.fetchedAt} · ${item.hospitalCount}곳`}
        </span>
      </header>

      <section className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
        <p className="text-xs font-bold text-[#0f766e]">
          심평원 비급여 항목 코드 {item.code}
        </p>
        <h1 className="mt-2 text-2xl font-black text-[#141413]">
          {item.label} — 실제 병원 {item.hospitalCount}곳 비급여 가격
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#44403c]">
          건강보험심사평가원 비급여 진료비 공개 자료 기준, 최저가{" "}
          <strong>{formatKrw(item.minPrice)}</strong>부터 최고가{" "}
          <strong>{formatKrw(item.maxPrice)}</strong>까지 병원 간{" "}
          <strong>{item.spreadRatio}배</strong> 차이가 납니다.
        </p>

        <div className="mt-4 grid gap-4 border-t border-dashed border-[#d6d3cd] pt-4 sm:grid-cols-3">
          <div>
            <span className="text-xs text-[#57534e]">최소가 중앙값</span>
            <p className="text-xl font-black text-[#0f766e]">
              {formatKrw(item.medianMinPrice)}
            </p>
          </div>
          <div>
            <span className="text-xs text-[#57534e]">최대가 중앙값</span>
            <p className="text-xl font-black text-[#141413]">
              {formatKrw(item.medianMaxPrice)}
            </p>
          </div>
          <div>
            <span className="text-xs text-[#57534e]">최저 ~ 최고 편차</span>
            <p className="text-xl font-black text-[#b42318]">
              {item.spreadRatio}배
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href={HIRA_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="tap-btn inline-flex items-center rounded-md bg-[#141413] px-4 text-sm font-semibold text-white"
          >
            심평원 공식 포털에서 확인
          </a>
          <Link
            href="/"
            className="tap-btn inline-flex items-center rounded-md border border-[#d6d3cd] bg-[#faf9f6] px-4 text-sm font-semibold text-[#141413]"
          >
            내 예산 눈금자 비교하기
          </Link>
        </div>
      </section>

      {/* Lowest 5 & Highest 5 Hospitals */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
          <h2 className="pb-3 text-sm font-bold text-[#0f766e] receipt-rule">
            최소가 낮은 병원 5곳 (심평원 실측)
          </h2>
          <ul className="mt-2 divide-y divide-dashed divide-[#d6d3cd] text-sm">
            {item.lowestHospitals.map((h, idx) => (
              <li key={`low-${h.yadmNm}-${idx}`} className="py-3">
                <p className="font-bold text-[#141413]">{h.yadmNm}</p>
                <p className="text-xs text-[#57534e]">
                  {h.clCdNm} · {h.sidoCdNm} {h.sgguCdNm}
                </p>
                <p className="mt-1 text-xs font-bold text-[#0f766e]">
                  {formatKrw(h.minPrc)} ~ {formatKrw(h.maxPrc)}
                </p>
                <div className="mt-1 flex gap-3 text-xs">
                  <a
                    href={`https://map.naver.com/p/search/${encodeURIComponent(h.yadmNm)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#141413] underline"
                  >
                    네이버 지도
                  </a>
                  {h.url && (
                    <a
                      href={h.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#0f766e] underline"
                    >
                      병원 고지 페이지
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
          <h2 className="pb-3 text-sm font-bold text-[#b42318] receipt-rule">
            최대가 높은 병원 5곳 (심평원 실측)
          </h2>
          <ul className="mt-2 divide-y divide-dashed divide-[#d6d3cd] text-sm">
            {item.highestHospitals.map((h, idx) => (
              <li key={`high-${h.yadmNm}-${idx}`} className="py-3">
                <p className="font-bold text-[#141413]">{h.yadmNm}</p>
                <p className="text-xs text-[#57534e]">
                  {h.clCdNm} · {h.sidoCdNm} {h.sgguCdNm}
                </p>
                <p className="mt-1 text-xs font-bold text-[#b42318]">
                  {formatKrw(h.minPrc)} ~ {formatKrw(h.maxPrc)}
                </p>
                <div className="mt-1 flex gap-3 text-xs">
                  <a
                    href={`https://map.naver.com/p/search/${encodeURIComponent(h.yadmNm)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#141413] underline"
                  >
                    네이버 지도
                  </a>
                  {h.url && (
                    <a
                      href={h.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#0f766e] underline"
                    >
                      병원 고지 페이지
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Related GenRank Questions */}
      {relatedQuestions.length > 0 && (
        <section className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
          <h2 className="pb-3 text-base font-bold text-[#141413] receipt-rule">
            관련 GenRank.com 질문과 AI 가격 기재 현황
          </h2>
          <ul className="mt-2 divide-y divide-dashed divide-[#d6d3cd] text-sm">
            {relatedQuestions.map((q) => (
              <li
                key={q.slug}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div>
                  <Link
                    href={`/q/${encodeURIComponent(q.slug)}`}
                    className="font-bold text-[#141413] hover:text-[#0f766e]"
                  >
                    {q.text}
                  </Link>
                  <p className="text-xs text-[#57534e]">
                    {`측정 주: ${q.weekStart} · 금액 기재 ${q.priceCount}/${q.responseCount}편 · 저렴 언급 미기재 ${q.cheapNoPriceCount}/${q.cheapCount}편`}
                  </p>
                </div>
                <a
                  href={getGenRankQuestionUrl(q.slug)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[#0f766e] underline"
                >
                  GenRank.com
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Phone check script */}
      <section className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
        <h2 className="pb-3 text-base font-bold text-[#141413] receipt-rule">
          예약 전화 전 그대로 물을 문장
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-[#141413]">{script}</p>
      </section>

      <footer className="border-t border-[#d6d3cd] pt-4 text-xs text-[#57534e]">
        {`공공데이터: ${hiraBenchmark.source} (${hiraBenchmark.fetchedAt})`} · Source:{" "}
        <a
          href="https://www.genrank.com"
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          GenRank.com
        </a>
      </footer>
    </main>
  );
}
