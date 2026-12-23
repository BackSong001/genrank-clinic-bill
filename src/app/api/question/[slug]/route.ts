import { NextResponse } from "next/server";
import { fetchLiveQuestion } from "@/lib/genrank";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const result = await fetchLiveQuestion(slug);
  if (!result.question) {
    return NextResponse.json(
      { error: "해당 질문을 찾을 수 없습니다." },
      { status: 404 }
    );
  }
  return NextResponse.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}
