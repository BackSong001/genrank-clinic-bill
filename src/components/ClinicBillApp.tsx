"use client";

import { useEffect, useMemo, useState } from "react";
import {
  buildPhoneCheckScript,
  buildWeeklyRecheckIcs,
  extractPricesKrw,
  formatKrw,
  getGenRankQuestionUrl,
  getModelShortName,
} from "@/lib/price-parser";
import type { HiraSearchResponse, MeasuredDataset, MeasuredQuestion } from "@/lib/types";

const SAVED_KEY = "clinic_bill_saved_v1";
const HIRA_PORTAL = "https://www.hira.or.kr/npay/index.do";

const SIDO_LIST = [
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

interface SavedClinic {
  id: string;
  name: string;
  item: string;
  note: string;
}

interface HiraBenchmarkItem {
  code: string;
  label: string;
  categoryName: string;
  hospitalCount: number;
  minPrice: number;
  medianMinPrice: number;
  medianMaxPrice: number;
  maxPrice: number;
  spreadRatio: number;
}

export function ClinicBillApp({
  dataset,
  hiraItems,
}: {
  dataset: MeasuredDataset;
  hiraItems: HiraBenchmarkItem[];
}) {
  const [category, setCategory] = useState<string>("치과");
  const [budgetMan, setBudgetMan] = useState<number>(120);
  const [itemQuery, setItemQuery] = useState<string>("임플란트");
  const [hospitalQuery, setHospitalQuery] = useState<string>("");
  const [sidoCd, setSidoCd] = useState<string>("110000");
  const [hiraLoading, setHiraLoading] = useState<boolean>(false);
  const [hiraResult, setHiraResult] = useState<HiraSearchResponse | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [saved, setSaved] = useState<SavedClinic[]>([]);
  const [deletedItem, setDeletedItem] = useState<{ item: SavedClinic; index: number } | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      try {
        const raw = localStorage.getItem(SAVED_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (Array.isArray(parsed)) setSaved(parsed as SavedClinic[]);
        }
      } catch {
        // ignore storage errors
      }
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const persistSaved = (next: SavedClinic[]) => {
    setSaved(next);
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const filteredQuestions = useMemo(
    () =>
      category === "전체"
        ? dataset.questions
        : dataset.questions.filter((q) => q.categoryName === category),
    [category, dataset.questions]
  );

  const selectedQuestion: MeasuredQuestion =
    filteredQuestions[0] ?? dataset.questions[0];

  // Extract all concrete KRW numbers mentioned across currently filtered questions
  const extractedPrices = useMemo(() => {
    const values: number[] = [];
    for (const q of filteredQuestions) {
      for (const r of q.responses) {
        for (const m of r.priceMentions) {
          values.push(...extractPricesKrw(m));
        }
      }
    }
    return values.sort((a, b) => a - b);
  }, [filteredQuestions]);

  const activeHiraItem = useMemo(() => {
    if (/레진|충치/.test(itemQuery)) return hiraItems.find((i) => i.code === "L1100") ?? hiraItems[0];
    if (/크라운|보철|금니/.test(itemQuery)) return hiraItems.find((i) => i.code === "O0100") ?? hiraItems[0];
    return hiraItems.find((i) => i.code === "H1100") ?? hiraItems[0];
  }, [hiraItems, itemQuery]);

  const minPrice = extractedPrices[0] ?? 0;
  const maxPrice = extractedPrices[extractedPrices.length - 1] ?? 0;
  const budgetKrw = budgetMan * 10_000;
  const rulerMax = Math.max(
    maxPrice,
    budgetKrw,
    activeHiraItem?.medianMaxPrice ?? 0,
    2_500_000
  );

  const phoneScript = buildPhoneCheckScript({
    treatment: itemQuery.trim() || category,
    clinicName: hospitalQuery.trim() || undefined,
    budgetKrw,
  });

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(phoneScript);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore permission errors
    }
  };

  const handleDownloadIcs = () => {
    const ics = buildWeeklyRecheckIcs({
      questionText: selectedQuestion.text,
      slug: selectedQuestion.slug,
      weekStart: dataset.summary.measuredWeek,
    });
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `clinic-bill-recheck-${dataset.summary.measuredWeek}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSearchHira = async (e: React.FormEvent) => {
    e.preventDefault();
    setHiraLoading(true);
    try {
      const qs = new URLSearchParams();
      if (itemQuery.trim()) qs.set("item", itemQuery.trim());
      if (hospitalQuery.trim()) qs.set("hospital", hospitalQuery.trim());
      if (sidoCd) qs.set("sido", sidoCd);
      const res = await fetch(`/api/hira?${qs.toString()}`, {
        signal: AbortSignal.timeout(12_000),
      });
      const data = (await res.json()) as HiraSearchResponse;
      setHiraResult(data);
    } catch (err) {
      const isTimeout = err instanceof DOMException && err.name === "TimeoutError";
      setHiraResult({
        status: "error",
        message: isTimeout
          ? "조회 응답이 12초 이상 지연되었습니다. 잠시 후 다시 시도해 주세요."
          : "조회 중 네트워크 오류가 발생했습니다.",
        items: [],
        totalCount: 0,
        sourceUrl: HIRA_PORTAL,
      });
    } finally {
      setHiraLoading(false);
    }
  };

  const handleSaveCandidate = (name: string, item: string, note: string) => {
    const id = `${name}-${item}`;
    if (saved.some((s) => s.id === id)) return;
    persistSaved([{ id, name, item, note }, ...saved].slice(0, 8));
  };

  const handleDeleteSaved = (index: number) => {
    const target = saved[index];
    if (!target) return;
    setDeletedItem({ item: target, index });
    persistSaved(saved.filter((_, idx) => idx !== index));
  };

  const handleUndoDelete = () => {
    if (!deletedItem) return;
    const next = [...saved];
    next.splice(Math.min(deletedItem.index, next.length), 0, deletedItem.item);
    persistSaved(next);
    setDeletedItem(null);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Category Filter + Instant Price Ruler (SVG) */}
      <section className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 receipt-rule">
          <h2 className="text-base font-bold text-[#141413]">
            진료 항목별 AI 가격 기재 눈금
          </h2>
          <span className="text-xs text-[#57534e]">
            {`측정 주: ${dataset.summary.measuredWeek}`}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {["치과", "임플란트", "치아교정", "피부과", "전체"].map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  if (cat === "임플란트") {
                    setItemQuery("임플란트");
                    setBudgetMan(150);
                  } else if (cat === "치아교정") {
                    setItemQuery("교정");
                    setBudgetMan(500);
                  } else if (cat === "피부과") {
                    setItemQuery("레이저");
                    setBudgetMan(30);
                  } else {
                    setItemQuery("스케일링");
                    setBudgetMan(120);
                  }
                }}
                className={`tap-btn rounded-md border px-4 text-sm font-semibold ${
                  active
                    ? "border-[#141413] bg-[#141413] text-white"
                    : "border-[#d6d3cd] bg-[#faf9f6] text-[#141413] hover:bg-[#f1efe9]"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Custom Hand-Crafted SVG Price Ruler */}
        <div className="mt-6 flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label htmlFor="budget-slider" className="text-sm font-semibold text-[#141413]">
              내 예상 예산: <strong className="text-[#0f766e]">{formatKrw(budgetKrw)}</strong>
            </label>
            <span className="text-xs text-[#57534e]">
              {extractedPrices.length > 0
                ? `AI 답변에 적힌 금액 범위: ${formatKrw(minPrice)} ~ ${formatKrw(maxPrice)} (${extractedPrices.length}건)`
                : "선택한 항목의 답변 원문에 금액 표기가 없습니다."}
            </span>
          </div>

          <svg
            viewBox="0 0 640 94"
            className="w-full"
            role="img"
            aria-label="AI 답변 금액, 심평원 병원 중앙값, 내 예산 이중 눈금자"
          >
            {/* Row 1: AI stated prices */}
            <rect x="16" y="26" width="608" height="4" rx="2" fill="#e7e5e0" />
            {extractedPrices.length > 0 && (
              <rect
                x={16 + (minPrice / rulerMax) * 608}
                y="22"
                width={Math.max(8, ((maxPrice - minPrice) / rulerMax) * 608)}
                height="12"
                rx="3"
                fill="#b42318"
                opacity="0.28"
              />
            )}
            {extractedPrices.map((p, idx) => {
              const cx = 16 + Math.min(1, p / rulerMax) * 608;
              return <circle key={`${p}-${idx}`} cx={cx} cy="28" r="4.5" fill="#b42318" />;
            })}

            {/* Row 2: HIRA actual hospital median min~max band */}
            <rect x="16" y="50" width="608" height="4" rx="2" fill="#e7e5e0" />
            {activeHiraItem && (
              <rect
                x={16 + Math.min(1, activeHiraItem.medianMinPrice / rulerMax) * 608}
                y="45"
                width={Math.max(
                  10,
                  ((Math.min(rulerMax, activeHiraItem.medianMaxPrice) -
                    Math.min(rulerMax, activeHiraItem.medianMinPrice)) /
                    rulerMax) *
                    608
                )}
                height="14"
                rx="3"
                fill="#141413"
                opacity="0.82"
              />
            )}

            {/* Ruler ticks */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const x = 16 + t * 608;
              return (
                <g key={t}>
                  <line x1={x} y1="62" x2={x} y2="70" stroke="#a8a29e" strokeWidth="1.5" />
                  <text
                    x={x}
                    y="86"
                    textAnchor={t === 0 ? "start" : t === 1 ? "end" : "middle"}
                    fontSize="11"
                    fill="#57534e"
                  >
                    {formatKrw(Math.round((rulerMax * t) / 10_000) * 10_000)}
                  </text>
                </g>
              );
            })}

            {/* User budget vertical teal marker */}
            <line
              x1={16 + Math.min(1, budgetKrw / rulerMax) * 608}
              y1="10"
              x2={16 + Math.min(1, budgetKrw / rulerMax) * 608}
              y2="68"
              stroke="#0f766e"
              strokeWidth="3"
            />
            <circle
              cx={16 + Math.min(1, budgetKrw / rulerMax) * 608}
              cy="10"
              r="5"
              fill="#0f766e"
            />
          </svg>

          <input
            id="budget-slider"
            type="range"
            min={10}
            max={1000}
            step={10}
            value={budgetMan}
            onChange={(e) => setBudgetMan(Number(e.target.value))}
            className="w-full accent-[#0f766e]"
          />
          <p className="text-xs text-[#57534e]">
            위 붉은 점: AI 답변 원문 금액 · 아래 먹색 막대:{" "}
            {activeHiraItem
              ? `심평원 ${activeHiraItem.label} ${activeHiraItem.hospitalCount}곳 중앙값(${formatKrw(activeHiraItem.medianMinPrice)}~${formatKrw(activeHiraItem.medianMaxPrice)})`
              : "심평원 병원 중앙값"}{" "}
            · 세로 청록 선: 내 예산
          </p>
        </div>

        {/* Phone Check Script & Immediate Actions */}
        <div className="mt-6 flex flex-col gap-2 border-t border-dashed border-[#d6d3cd] pt-4">
          <p className="text-xs font-semibold text-[#57534e]">
            예약 전화 전 그대로 읽어 물을 문장
          </p>
          <p className="rounded-md bg-[#faf9f6] p-4 text-sm leading-relaxed text-[#141413] border border-[#e7e5e0]">
            {phoneScript}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopyScript}
              className="tap-btn rounded-md bg-[#0f766e] px-4 text-sm font-semibold text-white hover:bg-[#115e59]"
            >
              {copied ? "복사 완료" : "질문 문장 복사"}
            </button>
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="tap-btn rounded-md border border-[#d6d3cd] bg-white px-4 text-sm font-semibold text-[#141413] hover:bg-[#f1efe9]"
            >
              다음 주 재확인 캘린더(.ics)
            </button>
            <a
              href={HIRA_PORTAL}
              target="_blank"
              rel="noopener noreferrer"
              className="tap-btn inline-flex items-center rounded-md border border-[#d6d3cd] bg-white px-4 text-sm font-semibold text-[#141413] hover:bg-[#f1efe9]"
            >
              심평원 비급여 포털 열기
            </a>
          </div>
        </div>
      </section>

      {/* 2. Live HIRA Non-Payment Medical Fee API Lookup */}
      <section className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 receipt-rule">
          <h2 className="text-base font-bold text-[#141413]">
            건강보험심사평가원 실제 비급여 금액 조회
          </h2>
          <span className="text-xs text-[#57534e]">의료법 제45조 비급여 고지 자료</span>
        </div>

        <form onSubmit={handleSearchHira} className="mt-4 grid gap-2 sm:grid-cols-4">
          <input
            type="text"
            value={itemQuery}
            onChange={(e) => setItemQuery(e.target.value)}
            placeholder="항목명 (예: 임플란트)"
            aria-label="비급여 항목명"
            className="min-h-[48px] rounded-md border border-[#d6d3cd] bg-[#faf9f6] px-3 text-sm text-[#141413] outline-none focus:border-[#0f766e]"
          />
          <input
            type="text"
            value={hospitalQuery}
            onChange={(e) => setHospitalQuery(e.target.value)}
            placeholder="병원명 (선택)"
            aria-label="병원명"
            className="min-h-[48px] rounded-md border border-[#d6d3cd] bg-[#faf9f6] px-3 text-sm text-[#141413] outline-none focus:border-[#0f766e]"
          />
          <select
            value={sidoCd}
            onChange={(e) => setSidoCd(e.target.value)}
            aria-label="지역 선택"
            className="min-h-[48px] rounded-md border border-[#d6d3cd] bg-[#faf9f6] px-3 text-sm text-[#141413] outline-none focus:border-[#0f766e]"
          >
            {SIDO_LIST.map((s) => (
              <option key={s.label} value={s.code}>
                {s.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={hiraLoading}
            className="tap-btn rounded-md bg-[#141413] px-4 text-sm font-semibold text-white hover:bg-[#292524] disabled:opacity-60"
          >
            {hiraLoading ? "조회 중..." : "비급여 금액 조회"}
          </button>
        </form>

        {hiraResult && hiraResult.status !== "ok" && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-[#d6d3cd] bg-[#faf9f6] p-4 text-sm text-[#141413]"
          >
            <p className="font-semibold text-[#b42318]">{hiraResult.message}</p>
            <p className="mt-2 text-xs text-[#57534e]">
              공식 포털에서도 같은 항목을 바로 확인할 수 있습니다:{" "}
              <a
                href={hiraResult.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#0f766e] underline"
              >
                hira.or.kr/npay
              </a>
            </p>
          </div>
        )}

        {hiraResult && hiraResult.status === "ok" && (
          <div className="mt-4 flex flex-col gap-2">
            <p className="text-xs text-[#57534e]">
              총 {hiraResult.totalCount.toLocaleString("ko-KR")}건 중 {hiraResult.items.length}건 표시
            </p>
            <div className="flex flex-col divide-y divide-dashed divide-[#d6d3cd]">
              {hiraResult.items.map((it, idx) => (
                <div
                  key={`${it.yadmNm}-${it.npayKorNm}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-[#141413]">
                      {it.yadmNm}{" "}
                      <span className="text-xs font-normal text-[#57534e]">({it.clCdNm})</span>
                    </p>
                    <p className="text-xs text-[#57534e]">
                      {it.npayKorNm} · {it.sidoCdNm} {it.sgguCdNm}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#0f766e]">
                      {it.minPrc === it.maxPrc
                        ? formatKrw(it.minPrc)
                        : `${formatKrw(it.minPrc)} ~ ${formatKrw(it.maxPrc)}`}
                    </span>
                    <a
                      href={`https://map.naver.com/p/search/${encodeURIComponent(it.yadmNm)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded border border-[#d6d3cd] bg-white px-2.5 py-1 text-xs font-semibold text-[#141413]"
                    >
                      지도
                    </a>
                    {it.url && (
                      <a
                        href={it.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded border border-[#d6d3cd] bg-white px-2.5 py-1 text-xs font-semibold text-[#0f766e]"
                      >
                        병원 고지
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        handleSaveCandidate(
                          it.yadmNm,
                          it.npayKorNm,
                          `${formatKrw(it.minPrc)} ~ ${formatKrw(it.maxPrc)}`
                        )
                      }
                      className="rounded border border-[#d6d3cd] bg-[#faf9f6] px-2.5 py-1 text-xs font-semibold text-[#141413]"
                    >
                      후보 저장
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 3. Filtered Question AI Responses Preview */}
      <section className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 receipt-rule">
          <h2 className="text-base font-bold text-[#141413]">
            {category} 질문별 AI 가격 기재 현황
          </h2>
          <span className="text-xs text-[#57534e]">
            {filteredQuestions.length}개 질문 · 각 링크는 GenRank.com 원문
          </span>
        </div>

        <div className="mt-2 flex flex-col divide-y divide-dashed divide-[#d6d3cd]">
          {filteredQuestions.map((q) => (
            <div key={q.slug} className="flex flex-col gap-2 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <a
                  href={`/q/${encodeURIComponent(q.slug)}`}
                  className="text-sm font-bold text-[#141413] underline decoration-[#d6d3cd] underline-offset-4 hover:text-[#0f766e]"
                >
                  {q.text}
                </a>
                <a
                  href={getGenRankQuestionUrl(q.slug)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[#0f766e] underline"
                >
                  GenRank 원문
                </a>
              </div>
              <p className="text-xs text-[#57534e]">
                {`측정 주: ${q.weekStart} · 답변 ${q.responseCount}편 중 금액 기재 ${q.priceCount}편 · 저렴 언급 ${q.cheapCount}편 중 금액 미기재 ${q.cheapNoPriceCount}편`}
              </p>
              <div className="flex flex-wrap gap-2">
                {q.responses.map((r) => (
                  <span
                    key={`${q.slug}-${r.modelId}`}
                    className={`rounded border px-2 py-1 text-xs font-medium ${
                      r.hasPrice
                        ? "border-[#0f766e] bg-[#f0fdfa] text-[#0f766e]"
                        : r.hasCheap
                          ? "border-[#b42318] bg-[#fef3f2] text-[#b42318]"
                          : "border-[#d6d3cd] bg-[#faf9f6] text-[#57534e]"
                    }`}
                  >
                    {getModelShortName(r.modelId)}:{" "}
                    {r.hasPrice
                      ? r.priceMentions.slice(0, 2).join(", ")
                      : r.hasCheap
                        ? "저렴 언급 · 금액 없음"
                        : "금액 없음"}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Saved Clinics (LocalStorage with Delete + Undo) */}
      {(saved.length > 0 || deletedItem) && (
        <section className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
          <h2 className="pb-4 text-base font-bold text-[#141413] receipt-rule">
            저장한 비교 후보 ({saved.length})
          </h2>
          {deletedItem && (
            <div className="mt-4 flex items-center justify-between gap-2 rounded-md bg-[#141413] p-4 text-xs text-white">
              <span>{deletedItem.item.name} 항목을 지웠습니다.</span>
              <button
                type="button"
                onClick={handleUndoDelete}
                className="rounded bg-white px-3 py-1 font-bold text-[#141413]"
              >
                되돌리기
              </button>
            </div>
          )}
          <div className="mt-2 flex flex-col divide-y divide-dashed divide-[#d6d3cd]">
            {saved.map((item, idx) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <p className="font-bold text-[#141413]">{item.name}</p>
                  <p className="text-xs text-[#57534e]">
                    {item.item} · {item.note}
                  </p>
                </div>
                <div className="flex gap-2">
                  <a
                    href={`https://map.naver.com/p/search/${encodeURIComponent(item.name)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded border border-[#d6d3cd] px-3 py-1.5 text-xs font-semibold text-[#141413]"
                  >
                    지도 열기
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDeleteSaved(idx)}
                    className="rounded border border-[#d6d3cd] px-3 py-1.5 text-xs font-semibold text-[#b42318]"
                  >
                    삭제
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
