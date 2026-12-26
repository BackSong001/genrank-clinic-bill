"use client";

import { useEffect, useMemo, useState } from "react";
import {
  buildPhoneCheckScript,
  buildQuoteShareText,
  buildWeeklyRecheckIcs,
  evaluateQuoteAgainstHira,
  extractPricesKrw,
  formatKrw,
  getGenRankQuestionUrl,
  getModelShortName,
} from "@/lib/price-parser";
import type { HiraSearchResponse, MeasuredDataset, MeasuredQuestion } from "@/lib/types";

const SAVED_KEY = "clinic_bill_saved_v2";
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

const ITEM_PRESETS: Record<string, number[]> = {
  H1100: [99, 140, 200, 250],
  L1100: [5, 10, 15, 25],
  O0100: [30, 45, 55, 70],
};

interface SavedClinic {
  id: string;
  name: string;
  item: string;
  itemCode: string;
  hiraMin: number;
  hiraMax: number;
  actualQuoteMan: string;
  savedWeek: string;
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
  sortedMinPrices: number[];
  sortedMaxPrices: number[];
}

export function ClinicBillApp({
  dataset,
  hiraItems,
  latestWeek,
}: {
  dataset: MeasuredDataset;
  hiraItems: HiraBenchmarkItem[];
  latestWeek: string;
}) {
  const [selectedCode, setSelectedCode] = useState<string>("H1100");
  const [quoteMan, setQuoteMan] = useState<number>(99);
  const [itemQuery, setItemQuery] = useState<string>("임플란트");
  const [hospitalQuery, setHospitalQuery] = useState<string>("");
  const [sidoCd, setSidoCd] = useState<string>("110000");
  const [hiraLoading, setHiraLoading] = useState<boolean>(false);
  const [hiraResult, setHiraResult] = useState<HiraSearchResponse | null>(null);
  const [copiedScript, setCopiedScript] = useState<boolean>(false);
  const [copiedStamp, setCopiedStamp] = useState<boolean>(false);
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

  const activeHiraItem = useMemo(
    () => hiraItems.find((i) => i.code === selectedCode) ?? hiraItems[0],
    [hiraItems, selectedCode]
  );

  const relatedQuestions = useMemo(() => {
    const cat = activeHiraItem?.categoryName ?? "임플란트";
    const list = dataset.questions.filter(
      (q) => q.categoryName === cat || q.categoryName === "치과"
    );
    return list.length > 0 ? list : dataset.questions;
  }, [activeHiraItem, dataset.questions]);

  const selectedQuestion: MeasuredQuestion =
    relatedQuestions[0] ?? dataset.questions[0];

  const extractedPrices = useMemo(() => {
    const values: number[] = [];
    for (const q of relatedQuestions) {
      for (const r of q.responses) {
        for (const m of r.priceMentions) {
          values.push(...extractPricesKrw(m));
        }
      }
    }
    return values.sort((a, b) => a - b);
  }, [relatedQuestions]);

  const quoteKrw = Math.max(10_000, quoteMan * 10_000);
  const evaluation = useMemo(
    () =>
      evaluateQuoteAgainstHira({
        quoteKrw,
        sortedMinPrices: activeHiraItem?.sortedMinPrices ?? [],
        sortedMaxPrices: activeHiraItem?.sortedMaxPrices ?? [],
        medianMinPrice: activeHiraItem?.medianMinPrice ?? 1_400_000,
        medianMaxPrice: activeHiraItem?.medianMaxPrice ?? 2_025_000,
      }),
    [quoteKrw, activeHiraItem]
  );

  const minAiPrice = extractedPrices[0] ?? 0;
  const maxAiPrice = extractedPrices[extractedPrices.length - 1] ?? 0;
  const sliderMaxMan = selectedCode === "H1100" ? 420 : selectedCode === "O0100" ? 110 : 40;
  const rulerMax = Math.max(
    quoteKrw,
    activeHiraItem?.medianMaxPrice ? Math.round(activeHiraItem.medianMaxPrice * 1.35) : 0,
    sliderMaxMan * 10_000
  );

  const phoneScript = buildPhoneCheckScript({
    treatment: activeHiraItem?.label ?? itemQuery,
    clinicName: hospitalQuery.trim() || undefined,
    budgetKrw: quoteKrw,
  });

  const handleSelectItem = (code: string) => {
    setSelectedCode(code);
    if (code === "H1100") {
      setItemQuery("임플란트");
      setQuoteMan(99);
    } else if (code === "L1100") {
      setItemQuery("복합레진");
      setQuoteMan(10);
    } else {
      setItemQuery("골드크라운");
      setQuoteMan(45);
    }
  };

  const handleCopyStamp = async () => {
    const text = buildQuoteShareText({
      itemLabel: activeHiraItem?.label ?? "치과임플란트",
      evaluation,
      weekStart: dataset.summary.measuredWeek,
    });
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title: "비급여 눈금 견적 판정", text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopiedStamp(true);
      setTimeout(() => setCopiedStamp(false), 1800);
    } catch {
      // ignore cancel/permission errors
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(phoneScript);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 1800);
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

  const handleSaveCandidate = (
    name: string,
    item: string,
    hiraMin: number,
    hiraMax: number
  ) => {
    const id = `${name}-${item}`;
    if (saved.some((s) => s.id === id)) return;
    persistSaved(
      [
        {
          id,
          name,
          item,
          itemCode: selectedCode,
          hiraMin,
          hiraMax,
          actualQuoteMan: "",
          savedWeek: dataset.summary.measuredWeek,
        },
        ...saved,
      ].slice(0, 8)
    );
  };

  const handleUpdateSavedQuote = (id: string, val: string) => {
    persistSaved(
      saved.map((s) => (s.id === id ? { ...s, actualQuoteMan: val } : s))
    );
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

  const presets = ITEM_PRESETS[selectedCode] ?? [99, 140, 200, 250];
  const stampStyle =
    evaluation.verdict === "low"
      ? "border-[#b42318] bg-[#fef3f2] text-[#b42318]"
      : evaluation.verdict === "high"
        ? "border-[#b42318] bg-[#fef3f2] text-[#b42318]"
        : "border-[#0f766e] bg-[#f0fdfa] text-[#0f766e]";

  return (
    <div className="flex flex-col gap-6">
      {/* 1. ABOVE-THE-FOLD: Instant Quote Percentile Stamp + Dual SVG Ruler */}
      <section
        data-testid="quote-tool-card"
        className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6"
      >
        {/* Item Pills */}
        <div className="flex flex-wrap gap-2" data-testid="item-pills">
          {hiraItems.map((item) => {
            const active = selectedCode === item.code;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => handleSelectItem(item.code)}
                className={`tap-btn rounded-md border px-3 text-xs font-bold sm:px-4 sm:text-sm ${
                  active
                    ? "border-[#141413] bg-[#141413] text-white"
                    : "border-[#d6d3cd] bg-[#faf9f6] text-[#141413] hover:bg-[#f1efe9]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Quote Input + Quick Presets */}
        <div className="mt-4 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="quote-input" className="text-sm font-bold text-[#141413]">
              방금 들은 견적 금액 (만 원)
            </label>
            <div className="flex items-center gap-1.5">
              {presets.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setQuoteMan(p)}
                  className={`rounded border px-2 py-1 text-xs font-semibold ${
                    quoteMan === p
                      ? "border-[#0f766e] bg-[#0f766e] text-white"
                      : "border-[#d6d3cd] bg-[#faf9f6] text-[#141413]"
                  }`}
                >
                  {`${p}만`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              id="quote-input"
              data-testid="quote-input"
              type="number"
              min={1}
              max={1000}
              value={quoteMan}
              onChange={(e) => setQuoteMan(Math.max(1, Number(e.target.value) || 1))}
              className="min-h-[48px] w-28 rounded-md border border-[#d6d3cd] bg-[#faf9f6] px-3 text-base font-black text-[#141413] outline-none focus:border-[#0f766e]"
            />
            <span className="text-sm font-bold text-[#141413]">만 원</span>
            <input
              aria-label="견적 금액 슬라이더"
              type="range"
              min={selectedCode === "L1100" ? 1 : 10}
              max={sliderMaxMan}
              step={selectedCode === "L1100" ? 1 : 5}
              value={Math.min(sliderMaxMan, quoteMan)}
              onChange={(e) => setQuoteMan(Number(e.target.value))}
              className="flex-1 accent-[#0f766e]"
            />
          </div>
        </div>

        {/* Instant Percentile Receipt Stamp */}
        <div
          data-testid="quote-stamp"
          className={`mt-4 flex flex-col gap-2 rounded-md border-2 p-3.5 ${stampStyle}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-base font-black">
              {`심평원 ${evaluation.hospitalCount}곳 기준 · ${evaluation.verdictLabel}`}
            </strong>
            <button
              type="button"
              onClick={handleCopyStamp}
              className="rounded border border-current bg-white px-2.5 py-1 text-xs font-bold"
            >
              {copiedStamp ? "복사 완료" : "판정 영수증 공유"}
            </button>
          </div>
          <p className="text-xs leading-relaxed text-[#141413]">{evaluation.guidance}</p>
        </div>

        {/* Dual SVG Price Ruler */}
        <div className="mt-4 flex flex-col gap-1.5" data-testid="dual-svg-ruler">
          <svg
            viewBox="0 0 640 88"
            className="w-full"
            role="img"
            aria-label="AI 답변 금액, 심평원 병원 중앙값, 내가 들은 견적 이중 눈금자"
          >
            {/* Row 1: AI stated prices */}
            <rect x="16" y="24" width="608" height="4" rx="2" fill="#e7e5e0" />
            {extractedPrices.length > 0 && (
              <rect
                x={16 + Math.min(1, minAiPrice / rulerMax) * 608}
                y="20"
                width={Math.max(
                  8,
                  ((Math.min(rulerMax, maxAiPrice) - Math.min(rulerMax, minAiPrice)) /
                    rulerMax) *
                    608
                )}
                height="12"
                rx="3"
                fill="#b42318"
                opacity="0.28"
              />
            )}
            {extractedPrices.map((p, idx) => {
              const cx = 16 + Math.min(1, p / rulerMax) * 608;
              return <circle key={`${p}-${idx}`} cx={cx} cy="26" r="4" fill="#b42318" />;
            })}

            {/* Row 2: HIRA actual hospital median min~max band */}
            <rect x="16" y="46" width="608" height="4" rx="2" fill="#e7e5e0" />
            {activeHiraItem && (
              <rect
                x={16 + Math.min(1, activeHiraItem.medianMinPrice / rulerMax) * 608}
                y="41"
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
                opacity="0.84"
              />
            )}

            {/* Ruler ticks */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const x = 16 + t * 608;
              return (
                <g key={t}>
                  <line x1={x} y1="58" x2={x} y2="65" stroke="#a8a29e" strokeWidth="1.5" />
                  <text
                    x={x}
                    y="80"
                    textAnchor={t === 0 ? "start" : t === 1 ? "end" : "middle"}
                    fontSize="11"
                    fill="#57534e"
                  >
                    {formatKrw(Math.round((rulerMax * t) / 10_000) * 10_000)}
                  </text>
                </g>
              );
            })}

            {/* User quote vertical teal marker */}
            <line
              x1={16 + Math.min(1, quoteKrw / rulerMax) * 608}
              y1="8"
              x2={16 + Math.min(1, quoteKrw / rulerMax) * 608}
              y2="64"
              stroke="#0f766e"
              strokeWidth="3"
            />
            <circle
              cx={16 + Math.min(1, quoteKrw / rulerMax) * 608}
              cy="8"
              r="5"
              fill="#0f766e"
            />
          </svg>
          <p className="text-xs text-[#57534e]">
            붉은 점: AI 답변 금액 · 먹색 막대:{" "}
            {activeHiraItem
              ? `심평원 ${activeHiraItem.hospitalCount}곳 중앙값(${formatKrw(activeHiraItem.medianMinPrice)}~${formatKrw(activeHiraItem.medianMaxPrice)})`
              : "심평원 중앙값"}{" "}
            · 청록 선: 내 견적({formatKrw(quoteKrw)})
          </p>
        </div>

        {/* Immediate Actions */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-dashed border-[#d6d3cd] pt-4">
          <button
            type="button"
            data-testid="copy-script-btn"
            onClick={handleCopyScript}
            className="tap-btn rounded-md bg-[#0f766e] px-4 text-sm font-semibold text-white hover:bg-[#115e59]"
          >
            {copiedScript ? "전화 질문 복사됨" : "예약 전화 질문 복사"}
          </button>
          <button
            type="button"
            onClick={handleDownloadIcs}
            className="tap-btn rounded-md border border-[#d6d3cd] bg-white px-4 text-sm font-semibold text-[#141413] hover:bg-[#f1efe9]"
          >
            다음 주 재확인(.ics)
          </button>
          <a
            href={HIRA_PORTAL}
            target="_blank"
            rel="noopener noreferrer"
            className="tap-btn inline-flex items-center rounded-md border border-[#d6d3cd] bg-white px-4 text-sm font-semibold text-[#141413] hover:bg-[#f1efe9]"
          >
            심평원 포털
          </a>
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
                          it.minPrc,
                          it.maxPrc
                        )
                      }
                      className="rounded border border-[#d6d3cd] bg-[#faf9f6] px-2.5 py-1 text-xs font-semibold text-[#141413]"
                    >
                      견적장 담기
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 3. Return Trigger: My Clinic Quote Ledger (Before vs After Consultation) */}
      <section
        data-testid="clinic-ledger-section"
        className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 receipt-rule">
          <h2 className="text-base font-bold text-[#141413]">
            내 병원 견적장 (전화·상담 후 실제 견적 비교)
          </h2>
          <span className="text-xs text-[#57534e]">
            기기에 자동 저장 · 상담 뒤 다시 열어 적으세요
          </span>
        </div>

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

        {saved.length === 0 ? (
          <p className="mt-4 text-xs leading-relaxed text-[#57534e]">
            위 심평원 조회에서 <strong>견적장 담기</strong>를 누르면 병원이 저장됩니다. 전화나 상담 후 실제 들은 금액을 적어 두면 해당 병원의 심평원 공개 범위와 바로 대조되고, 다음 주 새 측정 주(<code>GET /runs</code>)가 열리면 갱신 알림이 뜹니다.
          </p>
        ) : (
          <div className="mt-2 flex flex-col divide-y divide-dashed divide-[#d6d3cd]">
            {saved.map((item, idx) => {
              const actualKrw = Number(item.actualQuoteMan) > 0 ? Number(item.actualQuoteMan) * 10_000 : 0;
              const overMax = actualKrw > item.hiraMax;
              const underMin = actualKrw > 0 && actualKrw < item.hiraMin;
              const hasWeekUpdate = latestWeek > item.savedWeek;
              return (
                <div key={item.id} className="flex flex-col gap-2 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#141413]">
                        {item.name}
                        {hasWeekUpdate && (
                          <span className="ml-2 rounded bg-[#0f766e] px-1.5 py-0.5 text-[10px] font-bold text-white">
                            새 측정 주!
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[#57534e]">
                        {item.item} · 심평원 공개 {formatKrw(item.hiraMin)} ~ {formatKrw(item.hiraMax)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        placeholder="실제 견적(만)"
                        aria-label={`${item.name} 실제 견적 만원`}
                        value={item.actualQuoteMan}
                        onChange={(e) => handleUpdateSavedQuote(item.id, e.target.value)}
                        className="w-28 rounded border border-[#d6d3cd] bg-[#faf9f6] px-2 py-1.5 text-xs font-bold text-[#141413]"
                      />
                      <a
                        href={`https://map.naver.com/p/search/${encodeURIComponent(item.name)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded border border-[#d6d3cd] px-2.5 py-1.5 text-xs font-semibold text-[#141413]"
                      >
                        지도
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDeleteSaved(idx)}
                        className="rounded border border-[#d6d3cd] px-2.5 py-1.5 text-xs font-semibold text-[#b42318]"
                      >
                        삭제
                      </button>
                    </div>
                  </div>
                  {actualKrw > 0 && (
                    <p
                      className={`text-xs font-semibold ${
                        overMax || underMin ? "text-[#b42318]" : "text-[#0f766e]"
                      }`}
                    >
                      {overMax
                        ? `심평원 최대가(${formatKrw(item.hiraMax)})보다 ${formatKrw(actualKrw - item.hiraMax)} 높습니다. 추가 항목 내역을 확인하세요.`
                        : underMin
                          ? `심평원 최소가(${formatKrw(item.hiraMin)})보다 낮습니다. 보철·검사 포함 여부를 확인하세요.`
                          : `해당 병원 심평원 공개 범위(${formatKrw(item.hiraMin)}~${formatKrw(item.hiraMax)}) 안쪽입니다.`}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Related Question AI Price Status */}
      <section className="rounded-lg border border-[#d6d3cd] bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 receipt-rule">
          <h2 className="text-base font-bold text-[#141413]">
            {activeHiraItem?.label ?? "치과"} 관련 AI 답변 가격 기재 현황
          </h2>
          <span className="text-xs text-[#57534e]">
            {relatedQuestions.length}개 질문 · 각 링크는 GenRank.com 원문
          </span>
        </div>

        <div className="mt-2 flex flex-col divide-y divide-dashed divide-[#d6d3cd]">
          {relatedQuestions.slice(0, 6).map((q) => (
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
    </div>
  );
}
