import type { MetadataRoute } from "next";
import { getMeasuredDataset } from "@/lib/genrank";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://genrank-clinic-bill.vercel.app";
  const ds = getMeasuredDataset();
  return [
    { url: base, changeFrequency: "weekly", priority: 1 },
    ...ds.questions.map((q) => ({
      url: `${base}/q/${encodeURIComponent(q.slug)}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
