import { ImageResponse } from "next/og";
import { getMeasuredDataset } from "@/lib/genrank";

export const runtime = "edge";
export const alt = "비급여 눈금 — AI가 저렴하다고 한 치과·병원, 가격은 몇 편이나 적었을까?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  const { summary } = getMeasuredDataset();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#FAF9F6",
          color: "#141413",
          padding: "56px 64px",
          borderTop: "14px solid #0F766E",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 28, fontWeight: 800, color: "#0F766E" }}>비급여 눈금</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: "#44403C" }}>
            {`측정 주 ${summary.measuredWeek} · 답변 ${summary.totalResponses}편`}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div style={{ fontSize: 58, fontWeight: 900, lineHeight: 1.18 }}>
            AI가 &ldquo;저렴하다&rdquo;고 한 {summary.mentionsCheapCount}편 중 {summary.mentionsCheapWithoutPrice}편은 금액이 없습니다
          </div>
          <div style={{ fontSize: 26, color: "#44403C" }}>
            치과·임플란트·교정·피부과 예약 전화 전 심평원 비급여 금액 대조
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderTop: "2px solid #D6D3CD",
            paddingTop: "20px",
            fontSize: 22,
            color: "#57534E",
          }}
        >
          <span>의료법 제45조 비급여 고지 · 심평원 비급여 진료비 API</span>
          <span>Source: GenRank.com</span>
        </div>
      </div>
    ),
    size
  );
}
