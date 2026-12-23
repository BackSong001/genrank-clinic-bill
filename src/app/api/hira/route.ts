import { NextResponse } from "next/server";
import { searchHiraNonPayment } from "@/lib/hira";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const keyword = (searchParams.get("item") ?? "임플란트").trim();
  const hospitalName = (searchParams.get("hospital") ?? "").trim() || undefined;
  const sidoCd = (searchParams.get("sido") ?? "").trim() || undefined;

  if (!keyword && !hospitalName) {
    return NextResponse.json(
      {
        status: "empty",
        message: "진료 항목명(예: 임플란트, 스케일링)이나 병원명을 입력해 주세요.",
        items: [],
        totalCount: 0,
        sourceUrl: "https://www.hira.or.kr/npay/index.do",
      },
      { status: 400 }
    );
  }

  const data = await searchHiraNonPayment({
    keyword,
    hospitalName,
    sidoCd,
    numOfRows: 20,
  });

  return NextResponse.json(data, {
    status: data.status === "error" ? 502 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
