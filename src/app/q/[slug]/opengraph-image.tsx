import { ImageResponse } from "next/og";
import { getMeasuredQuestion } from "@/lib/genrank";

export const runtime = "edge";
export const alt = "질문별 AI 비급여 가격 기재 점검";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function QuestionOgImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const q = getMeasuredQuestion(slug);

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
          borderTop: "14px solid #B42318",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 26, fontWeight: 800, color: "#0F766E" }}>
            {`비급여 눈금 · ${q?.categoryName ?? "치과·병원"}`}
          </div>
          <div style={{ fontSize: 22, color: "#57534E" }}>
            {q ? `측정 주 ${q.weekStart}` : "Source: GenRank.com"}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div style={{ fontSize: 54, fontWeight: 900, lineHeight: 1.2 }}>
            {q?.text ?? slug}
          </div>
          <div style={{ fontSize: 28, color: "#B42318", fontWeight: 700 }}>
            {q
              ? `AI 답변 ${q.responseCount}편 중 금액 기재 ${q.priceCount}편 · 저렴 언급 ${q.cheapCount}편 중 미기재 ${q.cheapNoPriceCount}편`
              : "GenRank.com 답변 원문 가격 기재 실측"}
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
          <span>심평원 비급여 진료비 대조 · 전화 전 확인 문장</span>
          <span>Source: GenRank.com</span>
        </div>
      </div>
    ),
    size
  );
}
