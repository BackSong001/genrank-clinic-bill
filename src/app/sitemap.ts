import type { MetadataRoute } from "next";
import hiraBenchmark from "@/data/hira-benchmark.json";
import { getMeasuredDataset } from "@/lib/genrank";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://genrank-clinic-bill.vercel.app";
  const ds = getMeasuredDataset();
  return [
    { url: base, changeFrequency: "weekly", priority: 1 },
    ...hiraBenchmark.items.map((item) => ({
      url: `${base}/item/${encodeURIComponent(item.code)}`,
      changeFrequency: "weekly" as const,
      priority: 0.9,
    })),
    ...ds.questions.map((q) => ({
      url: `${base}/q/${encodeURIComponent(q.slug)}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
