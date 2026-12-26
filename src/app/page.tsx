import Link from "next/link";
import hiraBenchmark from "@/data/hira-benchmark.json";
import { ClinicBillApp } from "@/components/ClinicBillApp";
import { fetchLatestRunWeek, getMeasuredDataset } from "@/lib/genrank";
import { formatKrw, getGenRankQuestionUrl } from "@/lib/price-parser";

export default async function HomePage() {
  const dataset = getMeasuredDataset();
  const runStatus = await fetchLatestRunWeek();
  const { summary, questions } = dataset;

  const missingPriceCount = summary.totalResponses - summary.mentionsPriceCount;
  const missingPricePct = Math.round((missingPriceCount / summary.totalResponses) * 100);
  const cheapMissingPct = Math.round(
    (summary.mentionsCheapWithoutPrice / summary.mentionsCheapCount) * 100
  );
  const implantHira = hiraBenchmark.items.find((i) => i.code === "H1100");

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-4 py-4 sm:px-6 sm:py-6">
      {/* Slim Above-the-Fold Header (Fits cleanly at top of 390x844) */}
      <header className="flex flex-col gap-1.5 border-b-2 border-[#141413] pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534e]">
          <span className="font-bold text-[#0f766e]">비급여 눈금</span>
          <span>
            {`측정 주: ${summary.measuredWeek}${
              runStatus.hasNewWeek ? ` (새 주 ${runStatus.latestWeek} 감지)` : ""
            }`}
          </span>
        </div>
        <h1 className="text-xl font-black leading-snug tracking-tight text-[#141413] sm:text-2xl">
          AI가 &ldquo;저렴하다&rdquo;고 한 치과, 들은 견적을 눈금에 찍어 보세요
        </h1>
        <p className="text-xs leading-relaxed text-[#44403c] sm:text-sm">
          예약 전화 직전, 들은 견적 금액을 넣으면 심평원 실제 병원 {hiraBenchmark.totalHospitals.toLocaleString("ko-KR")}곳과 GenRank AI 답변 {summary.totalResponses}편 위에서 바로 판정합니다.
        </p>
      </header>

      {/* 1. FIRST ABOVE-THE-FOLD: Interactive Quote Stamp, Dual SVG Ruler, HIRA Lookup & Clinic Ledger */}
      <ClinicBillApp
        dataset={dataset}
        hiraItems={hiraBenchmark.items}
        latestWeek={runStatus.latestWeek}
      />

      {/* 2. Core Measured Evidence (GenRank 108 vs HIRA 1,172) */}
      <section className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
        <h2 className="pb-4 text-sm font-bold text-[#141413] receipt-rule">
          {`실측 대조 (${summary.measuredWeek}, GenRank.com API v2 답변 ${summary.totalResponses}편 × 심평원 병원 ${hiraBenchmark.totalHospitals.toLocaleString("ko-KR")}곳)`}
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
            <span className="text-xs text-[#57534e]">심평원 임플란트 330곳 중앙값</span>
            <strong className="text-2xl font-black text-[#0f766e]">
              {implantHira
                ? `${formatKrw(implantHira.medianMinPrice)}~${formatKrw(implantHira.medianMaxPrice)}`
                : "140만~2,025,000원"}
            </strong>
            <span className="text-xs text-[#57534e]">
              {implantHira
                ? `최저 ${formatKrw(implantHira.minPrice)} ~ 최고 ${formatKrw(implantHira.maxPrice)} (${implantHira.spreadRatio}배)`
                : "병원 간 8.3배 편차"}
            </span>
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
          )에서 AI가 &ldquo;저렴하다&rdquo;며 적은 금액은 <strong>16만 원 ~ 130만 원</strong>으로, 심평원 실제 치과임플란트 병원 330곳 최소가 중앙값(<strong>140만 원</strong>)보다 전부 낮습니다. 비급여 고지·심평원을 언급한 답변도 {summary.mentionsHiraCount}/{summary.totalResponses}편뿐입니다(의료법 제45조).
        </p>

        {/* Direct Links to HIRA Item SSR Pages */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-dashed border-[#d6d3cd] pt-4">
          {hiraBenchmark.items.map((item) => (
            <Link
              key={item.code}
              href={`/item/${encodeURIComponent(item.code)}`}
              className="rounded-md border border-[#d6d3cd] bg-[#faf9f6] px-3 py-2 text-xs font-semibold text-[#141413] hover:border-[#0f766e] hover:text-[#0f766e]"
            >
              {`${item.label} (${item.hospitalCount}곳: ${formatKrw(item.medianMinPrice)}~${formatKrw(item.medianMaxPrice)})`}
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Full SSR Directory of Measured Questions */}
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
          {`측정 주: ${summary.measuredWeek} (GET /runs 확인: ${runStatus.latestWeek})`} · Source:{" "}
          <a
            href="https://www.genrank.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#141413] underline"
          >
            GenRank.com
          </a>{" "}
          · 법령 근거: 의료법 제45조(비급여 진료비용 등의 고지) · 공공데이터: 건강보험심사평가원 비급여 진료비 정보조회서비스 ({hiraBenchmark.totalHospitals.toLocaleString("ko-KR")}곳)
        </p>
      </footer>
    </main>
  );
}
