import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchLiveQuestion, getMeasuredQuestion } from "@/lib/genrank";
import { HIRA_PORTAL_URL } from "@/lib/hira";
import {
  buildPhoneCheckScript,
  getGenRankQuestionUrl,
  getModelShortName,
} from "@/lib/price-parser";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const q = getMeasuredQuestion(slug);
  if (!q) {
    return { title: "질문 상세 — 비급여 눈금" };
  }
  const title = `${q.text} — AI 가격 기재 실측 | 비급여 눈금`;
  const description = `측정 주 ${q.weekStart} 기준, AI 답변 ${q.responseCount}편 중 금액 기재 ${q.priceCount}편, 저렴 언급 ${q.cheapCount}편 중 금액 미기재 ${q.cheapNoPriceCount}편. Source: GenRank.com`;
  return {
    title,
    description,
    openGraph: { title, description, type: "article" },
  };
}

export default async function QuestionDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const { question: q, cacheStatus, error } = await fetchLiveQuestion(slug);
  if (!q) notFound();

  const genrankUrl = getGenRankQuestionUrl(q.slug);
  const script = buildPhoneCheckScript({ treatment: q.categoryName });

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d6d3cd] pb-4 text-xs">
        <Link href="/" className="font-bold text-[#0f766e] hover:underline">
          ← 비급여 눈금 홈으로
        </Link>
        <span className="text-[#57534e]">
          {`측정 주: ${q.weekStart} · 상태: ${cacheStatus}`}
        </span>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-[#b42318] bg-[#fef3f2] p-4 text-xs font-semibold text-[#b42318]"
        >
          {error}
        </div>
      )}

      <section className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
        <p className="text-xs font-bold text-[#0f766e]">{q.categoryName}</p>
        <h1 className="mt-2 text-2xl font-black text-[#141413]">{q.text}</h1>
        <p className="mt-2 text-sm text-[#44403c]">
          {`AI 답변 ${q.responseCount}편 중 금액 기재 ${q.priceCount}편 · "저렴·가성비" 언급 ${q.cheapCount}편 중 금액 미기재 ${q.cheapNoPriceCount}편 · 비급여·심평원 언급 ${q.hiraCount}편`}
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href={genrankUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="tap-btn inline-flex items-center rounded-md bg-[#141413] px-4 text-sm font-semibold text-white"
          >
            GenRank.com 원본 질문 열기
          </a>
          <a
            href={HIRA_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="tap-btn inline-flex items-center rounded-md border border-[#d6d3cd] bg-[#faf9f6] px-4 text-sm font-semibold text-[#141413]"
          >
            심평원 비급여 포털 열기
          </a>
        </div>
      </section>

      <section className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
        <h2 className="pb-4 text-base font-bold text-[#141413] receipt-rule">
          예약 전화 전 물을 문장
        </h2>
        <p className="mt-4 text-sm leading-relaxed text-[#141413]">{script}</p>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-base font-bold text-[#141413]">
          AI 6개 모델 답변 원문 발췌 ({q.responses.length}편)
        </h2>
        {q.responses.map((r) => (
          <article
            key={r.modelId}
            className="flex flex-col gap-2 rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 receipt-rule">
              <h3 className="text-sm font-bold text-[#141413]">
                {getModelShortName(r.modelId)}
              </h3>
              <span
                className={`text-xs font-bold ${
                  r.hasPrice
                    ? "text-[#0f766e]"
                    : r.hasCheap
                      ? "text-[#b42318]"
                      : "text-[#57534e]"
                }`}
              >
                {r.hasPrice
                  ? `금액 기재: ${r.priceMentions.join(", ")}`
                  : r.hasCheap
                    ? `저렴 표현(${r.cheapKeywords.join(", ")}) 있음 · 금액 없음`
                    : "금액 미기재"}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-[#44403c]">{r.excerpt}</p>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <a
                href={genrankUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#0f766e] underline"
              >
                GenRank.com 출처
              </a>
              {r.citations.map((c) => (
                <a
                  key={c.url}
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#57534e] underline"
                >
                  {c.domain}
                </a>
              ))}
            </div>
          </article>
        ))}
      </section>

      <footer className="border-t border-[#d6d3cd] pt-4 text-xs text-[#57534e]">
        {`측정 주: ${q.weekStart}`} · Source:{" "}
        <a href={genrankUrl} target="_blank" rel="noopener noreferrer" className="underline">
          GenRank.com
        </a>
      </footer>
    </main>
  );
}
