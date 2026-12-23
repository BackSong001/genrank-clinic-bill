import fs from "node:fs";
import path from "node:path";

const key = process.env.GENRANKAPI_KEY?.trim();
if (!key) {
  console.error("GENRANKAPI_KEY environment variable is required.");
  process.exit(1);
}

const cats = [
  { key: "services-health-dental", name: "치과" },
  { key: "services-health-implant", name: "임플란트" },
  { key: "services-health-orthodontics", name: "치아교정" },
  { key: "services-health-dermatology", name: "피부과" },
];
const priceRe = /(\d{1,3}(?:,\d{3})+|\d+\s*(?:만|천))\s*원/g;
const cheapRe = /(저렴|가성비|합리적|부담\s*없|착한\s*가격|싼|낮은\s*가격|가격\s*경쟁력|비싸지\s*않)/g;
const verifyRe = /(비급여|심평원|건강보험심사평가원|고지|사전\s*고지|가격표|비용\s*공개)/g;

async function main() {
  const collected = [];
  let weekStart = "";
  let totalResponses = 0;
  let mentionsPriceCount = 0;
  let mentionsCheapCount = 0;
  let mentionsCheapWithoutPrice = 0;
  let mentionsHiraCount = 0;
  const priceSamples = [];

  for (const cat of cats) {
    const qRes = await fetch(
      `https://www.genrank.com/api/v2/categories/${cat.key}/questions?language=ko&limit=10`,
      { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(12000) }
    );
    if (!qRes.ok) throw new Error(`Failed category ${cat.key}: ${qRes.status}`);
    const qData = await qRes.json();
    const questions = (qData.questions || []).filter((q) => q.status === "active").slice(0, 6);

    for (const q of questions) {
      const rRes = await fetch(
        `https://www.genrank.com/api/v2/questions/${encodeURIComponent(q.slug)}/results?language=ko`,
        { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000) }
      );
      if (!rRes.ok) continue;
      const rData = await rRes.json();
      if (!weekStart && rData.week_start) weekStart = rData.week_start;
      const resps = (rData.responses || []).filter((r) => r.status === "ok" && r.response_text);

      let qPrice = 0;
      let qCheap = 0;
      let qCheapNoPrice = 0;
      let qHira = 0;
      const parsedResponses = [];

      for (const r of resps) {
        totalResponses++;
        const text = r.response_text || "";
        const priceMatches = text.match(priceRe) || [];
        const cheapMatches = text.match(cheapRe) || [];
        const hiraMatches = text.match(verifyRe) || [];
        const hasPrice = priceMatches.length > 0;
        const hasCheap = cheapMatches.length > 0;
        const hasHira = hiraMatches.length > 0;

        if (hasPrice) {
          mentionsPriceCount++;
          qPrice++;
          if (priceSamples.length < 12) {
            priceSamples.push({ slug: q.slug, model: r.model_id, amounts: priceMatches.slice(0, 4) });
          }
        }
        if (hasCheap) {
          mentionsCheapCount++;
          qCheap++;
          if (!hasPrice) {
            mentionsCheapWithoutPrice++;
            qCheapNoPrice++;
          }
        }
        if (hasHira) {
          mentionsHiraCount++;
          qHira++;
        }

        const topEntities = [...(r.entities || [])]
          .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
          .slice(0, 5)
          .map((e) => ({ name: e.name, rank: e.rank, slug: e.slug }));

        parsedResponses.push({
          modelId: r.model_id,
          hasPrice,
          priceMentions: priceMatches.slice(0, 6),
          hasCheap,
          cheapKeywords: [...new Set(cheapMatches)].slice(0, 4),
          hasHira,
          hiraKeywords: [...new Set(hiraMatches)].slice(0, 4),
          entities: topEntities,
          citations: (r.citations || []).slice(0, 4).map((c) => ({ domain: c.domain, url: c.url })),
          excerpt: text.replace(/\s+/g, " ").trim().slice(0, 260),
        });
      }

      collected.push({
        slug: q.slug,
        text: q.text,
        categoryKey: cat.key,
        categoryName: cat.name,
        weekStart: rData.week_start || weekStart,
        responseCount: resps.length,
        priceCount: qPrice,
        cheapCount: qCheap,
        cheapNoPriceCount: qCheapNoPrice,
        hiraCount: qHira,
        responses: parsedResponses,
      });
    }
  }

  const outPath = path.resolve("src/data/genrank-measured.json");
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        summary: {
          measuredWeek: weekStart,
          categoryCount: cats.length,
          questionCount: collected.length,
          totalResponses,
          mentionsPriceCount,
          mentionsCheapCount,
          mentionsCheapWithoutPrice,
          mentionsHiraCount,
          priceSamples,
        },
        questions: collected,
      },
      null,
      2
    ) + "\n"
  );
  console.log(`Updated ${outPath} (${weekStart}, ${totalResponses} responses)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
