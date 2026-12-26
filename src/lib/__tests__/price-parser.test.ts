import { describe, expect, it } from "vitest";
import measured from "@/data/genrank-measured.json";
import hiraBenchmark from "@/data/hira-benchmark.json";
import {
  buildPhoneCheckScript,
  buildQuoteShareText,
  buildWeeklyRecheckIcs,
  evaluateQuoteAgainstHira,
  extractPricesKrw,
  formatKrw,
  getGenRankQuestionUrl,
  parseKoreanPriceToKrw,
} from "../price-parser";

describe("price-parser & measured GenRank dataset", () => {
  it("parses Korean KRW prices accurately", () => {
    expect(parseKoreanPriceToKrw("165만원")).toBe(1_650_000);
    expect(parseKoreanPriceToKrw("99만 원")).toBe(990_000);
    expect(parseKoreanPriceToKrw("165,000원")).toBe(165_000);
    expect(parseKoreanPriceToKrw("2,000원")).toBe(2_000);
    expect(formatKrw(1_500_000)).toBe("150만 원");
    expect(formatKrw(165_000)).toBe("165,000원");
  });

  it("extracts valid medical price ranges and ignores tiny numbers", () => {
    const prices = extractPricesKrw(
      "평균 99만 원~130만 원이며, 주차 2,000원 별도, 최대 220만원입니다."
    );
    expect(prices).toEqual([990_000, 1_300_000, 2_200_000]);
  });

  it("verifies measured dataset counts match real question rows", () => {
    const sumResponses = measured.questions.reduce((s, q) => s + q.responseCount, 0);
    const sumPrice = measured.questions.reduce((s, q) => s + q.priceCount, 0);
    const sumCheap = measured.questions.reduce((s, q) => s + q.cheapCount, 0);
    const sumCheapNoPrice = measured.questions.reduce(
      (s, q) => s + q.cheapNoPriceCount,
      0
    );
    const sumHira = measured.questions.reduce((s, q) => s + q.hiraCount, 0);

    expect(measured.summary.questionCount).toBe(measured.questions.length);
    expect(measured.summary.totalResponses).toBe(sumResponses);
    expect(measured.summary.mentionsPriceCount).toBe(sumPrice);
    expect(measured.summary.mentionsCheapCount).toBe(sumCheap);
    expect(measured.summary.mentionsCheapWithoutPrice).toBe(sumCheapNoPrice);
    expect(measured.summary.mentionsHiraCount).toBe(sumHira);
  });

  it("builds phone-check script, GenRank URL, and .ics calendar payload", () => {
    const script = buildPhoneCheckScript({
      treatment: "임플란트",
      clinicName: "서울치과",
      budgetKrw: 1_200_000,
    });
    expect(script).toContain("임플란트");
    expect(script).toContain("서울치과");
    expect(script).toContain("120만 원");

    expect(getGenRankQuestionUrl("dental-network-brands-affordable")).toBe(
      "https://www.genrank.com/ko-kr/q/dental-network-brands-affordable"
    );

    const ics = buildWeeklyRecheckIcs({
      questionText: "임플란트 잘하는 치과 추천해 줘",
      slug: "health-implant-best-general",
      weekStart: "2026-12-20",
    });
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("DTSTART:20261227T010000Z");
    expect(ics).toContain("END:VCALENDAR");
  });

  it("verifies real HIRA 1,172-hospital benchmark totals and median ordering", () => {
    const sumHospitals = hiraBenchmark.items.reduce((s, i) => s + i.hospitalCount, 0);
    expect(hiraBenchmark.totalHospitals).toBe(sumHospitals);
    expect(hiraBenchmark.items.length).toBe(3);
    for (const item of hiraBenchmark.items) {
      expect(item.minPrice).toBeGreaterThan(0);
      expect(item.minPrice).toBeLessThanOrEqual(item.medianMinPrice);
      expect(item.medianMinPrice).toBeLessThanOrEqual(item.medianMaxPrice);
      expect(item.medianMaxPrice).toBeLessThanOrEqual(item.maxPrice);
      expect(item.lowestHospitals.length).toBeGreaterThan(0);
      expect(item.highestHospitals.length).toBeGreaterThan(0);
    }
  });

  it("evaluates user clinic quotes accurately against real HIRA 330-hospital distribution", () => {
    const implant = hiraBenchmark.items.find((i) => i.code === "H1100");
    expect(implant).toBeDefined();
    if (!implant) return;

    const lowEval = evaluateQuoteAgainstHira({
      quoteKrw: 990_000,
      sortedMinPrices: implant.sortedMinPrices,
      sortedMaxPrices: implant.sortedMaxPrices,
      medianMinPrice: implant.medianMinPrice,
      medianMaxPrice: implant.medianMaxPrice,
    });
    expect(lowEval.verdict).toBe("low");
    expect(lowEval.hospitalCount).toBe(implant.sortedMinPrices.length);

    const highEval = evaluateQuoteAgainstHira({
      quoteKrw: 2_500_000,
      sortedMinPrices: implant.sortedMinPrices,
      sortedMaxPrices: implant.sortedMaxPrices,
      medianMinPrice: implant.medianMinPrice,
      medianMaxPrice: implant.medianMaxPrice,
    });
    expect(highEval.verdict).toBe("high");
    expect(highEval.topPercent).toBeLessThan(40);

    const share = buildQuoteShareText({
      itemLabel: implant.label,
      evaluation: highEval,
      weekStart: "2026-12-20",
    });
    expect(share).toContain("250만 원");
    expect(share).toContain("Source: GenRank.com");
  });
});
