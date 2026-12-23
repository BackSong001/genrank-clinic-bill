import type { Metadata } from "next";
import "./globals.css";

const SITE_URL = "https://genrank-clinic-bill.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "비급여 눈금 — AI가 저렴하다고 한 치과·병원, 실제 가격은?",
  description:
    "치과·임플란트·교정·피부과 예약 전, AI 답변 108편의 가격 기재 여부를 실측하고 건강보험심사평가원 비급여 진료비 API와 대조합니다. Source: GenRank.com",
  robots: { index: true, follow: true },
  openGraph: {
    title: "비급여 눈금 — AI가 저렴하다고 한 치과·병원, 실제 가격은?",
    description:
      "AI가 저렴하다고 적은 답변 20편 중 16편은 금액을 안 적었습니다. 예약 전화 전 실제 심평원 비급여 가격과 확인할 문장을 바로 챙기세요.",
    url: SITE_URL,
    siteName: "비급여 눈금",
    locale: "ko_KR",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="min-h-screen overflow-x-hidden antialiased">{children}</body>
    </html>
  );
}
