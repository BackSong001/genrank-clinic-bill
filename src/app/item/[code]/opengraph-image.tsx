import { ImageResponse } from "next/og";
import hiraBenchmark from "@/data/hira-benchmark.json";
import { formatKrw } from "@/lib/price-parser";

export const runtime = "edge";
export const alt = "심평원 비급여 항목별 실제 병원 가격";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function HiraItemOgImage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const item = hiraBenchmark.items.find(
    (i) => i.code.toLowerCase() === code.trim().toLowerCase()
  );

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
          <div style={{ fontSize: 26, fontWeight: 800, color: "#0F766E" }}>
            {`비급여 눈금 · 심평원 ${item?.code ?? code}`}
          </div>
          <div style={{ fontSize: 22, color: "#57534E" }}>
            {item ? `실제 병원 ${item.hospitalCount}곳` : "건강보험심사평가원"}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div style={{ fontSize: 56, fontWeight: 900, lineHeight: 1.2 }}>
            {item ? `${item.label} 실제 비급여 가격` : "심평원 비급여 가격 대조"}
          </div>
          <div style={{ fontSize: 28, color: "#B42318", fontWeight: 700 }}>
            {item
              ? `최소가 중앙값 ${formatKrw(item.medianMinPrice)} · 최대가 중앙값 ${formatKrw(item.medianMaxPrice)} (편차 ${item.spreadRatio}배)`
              : "병원별 최소~최대 비급여 금액 대조"}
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
          <span>의료법 제45조 비급여 고지 · 심평원 API</span>
          <span>Source: GenRank.com</span>
        </div>
      </div>
    ),
    size
  );
}
