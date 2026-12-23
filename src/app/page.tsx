import { ClinicBillApp } from "@/components/ClinicBillApp";
import { getMeasuredDataset } from "@/lib/genrank";
import { getGenRankQuestionUrl } from "@/lib/price-parser";

export default function HomePage() {
  const dataset = getMeasuredDataset();
  const { summary, questions } = dataset;

  const missingPriceCount = summary.totalResponses - summary.mentionsPriceCount;
  const missingPricePct = Math.round((missingPriceCount / summary.totalResponses) * 100);
  const cheapMissingPct = Math.round(
    (summary.mentionsCheapWithoutPrice / summary.mentionsCheapCount) * 100
  );

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <header className="flex flex-col gap-2 border-b-2 border-[#141413] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534e]">
          <span className="font-bold text-[#0f766e]">비급여 눈금</span>
          <span>{`측정 주: ${summary.measuredWeek} · 답변 ${summary.totalResponses}편 실측`}</span>
        </div>
        <h1 className="text-2xl font-black leading-snug tracking-tight text-[#141413] sm:text-3xl">
          AI가 &ldquo;저렴하다&rdquo;고 한 치과·병원, 실제 금액은 몇 편이나 적었을까?
        </h1>
        <p className="text-sm leading-relaxed text-[#44403c]">
          치과·임플란트·교정·피부과 예약 전화를 걸기 직전, AI 답변에 빠진 비급여 금액을 확인하고 건강보험심사평가원 공개 자료와 대조하는 도구입니다.
        </p>
      </header>

      {/* Core Measured Evidence (Receipt Summary) */}
      <section className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
        <h2 className="pb-4 text-sm font-bold text-[#141413] receipt-rule">
          {`실측 요약 (2026-12-20, GenRank.com API v2 · 4개 분야 질문 ${summary.questionCount}개 · 답변 ${summary.totalResponses}편)`}
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-[#57534e]">금액(원)을 빠뜨린 답변</span>
            <strong className="text-2xl font-black text-[#b42318]">
              {missingPriceCount} / {summary.totalResponses}편
            </strong>
            <span className="text-xs text-[#57534e]">{missingPricePct}%가 가격 없이 추천</span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs text-[#57534e]">&ldquo;저렴·가성비&rdquo; 중 금액 없음</span>
            <strong className="text-2xl font-black text-[#b42318]">
              {summary.mentionsCheapWithoutPrice} / {summary.mentionsCheapCount}편
            </strong>
            <span className="text-xs text-[#57534e]">{cheapMissingPct}%가 근거 금액 미기재</span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs text-[#57534e]">비급여 고지·심평원 언급</span>
            <strong className="text-2xl font-black text-[#0f766e]">
              {summary.mentionsHiraCount} / {summary.totalResponses}편
            </strong>
            <span className="text-xs text-[#57534e]">의료법 제45조 고지 의무 기준</span>
          </div>
        </div>
        <p className="mt-4 border-t border-dashed border-[#d6d3cd] pt-4 text-xs leading-relaxed text-[#57534e]">
          같은 질문(
          <a
            href={getGenRankQuestionUrl("dental-network-brands-affordable")}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#0f766e] underline"
          >
            dental-network-brands-affordable
          </a>
          ) 안에서도 AI가 적은 금액은 <strong>16만 원 ~ 130만 원</strong>까지 8배 넘게 벌어집니다. 모든 수치는 GenRank.com API v2 답변 원문에서 규칙으로 뽑은 값입니다.
        </p>
      </section>

      {/* Interactive Price Ruler, Script, HIRA Lookup & Saved Candidates */}
      <ClinicBillApp dataset={dataset} />

      {/* Full SSR Directory of Measured Questions */}
      <section className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
        <h2 className="pb-4 text-base font-bold text-[#141413] receipt-rule">
          {`전체 측정 질문 ${questions.length}개 목록`}
        </h2>
        <ul className="mt-2 divide-y divide-dashed divide-[#d6d3cd]">
          {questions.map((q) => (
            <li
              key={`list-${q.slug}`}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
            >
              <a
                href={`/q/${encodeURIComponent(q.slug)}`}
                className="font-semibold text-[#141413] hover:text-[#0f766e]"
              >
                [{q.categoryName}] {q.text}
              </a>
              <div className="flex items-center gap-3 text-xs">
                <span className="text-[#57534e]">
                  {`금액 ${q.priceCount}/${q.responseCount}`}
                </span>
                <a
                  href={getGenRankQuestionUrl(q.slug)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#0f766e] underline"
                >
                  GenRank.com
                </a>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#d6d3cd] pt-4 text-xs leading-relaxed text-[#57534e]">
        <p>
          {`측정 주: ${summary.measuredWeek}`} · Source:{" "}
          <a
            href="https://www.genrank.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#141413] underline"
          >
            GenRank.com
          </a>{" "}
          · 법령 근거: 의료법 제45조(비급여 진료비용 등의 고지) · 공공데이터: 건강보험심사평가원 비급여 진료비 정보조회서비스
        </p>
      </footer>
    </main>
  );
}
