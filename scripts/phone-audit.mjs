import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("@playwright/test");

const BASE_URL = process.env.AUDIT_URL || "http://127.0.0.1:3130";
const VIEWPORTS = [
  { name: "360x800", width: 360, height: 800 },
  { name: "390x844", width: 390, height: 844 },
  { name: "430x932", width: 430, height: 932 },
];
const ROUTES = ["/", "/q/dental-network-brands-affordable", "/item/H1100"];

async function auditFirstHtml(route) {
  const res = await fetch(`${BASE_URL}${route}`);
  const html = await res.text();
  const textOnly = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    status: res.status,
    htmlBytes: html.length,
    visibleChars: textOnly.length,
    hasOgImage: /property="og:image"/i.test(html),
    hasWeekStart: /측정 주:\s*\d{4}-\d{2}-\d{2}|2026-12-\d{2}/.test(html),
    hasGenRankLink: /https:\/\/www\.genrank\.com\/ko-kr\/q\//.test(html),
    hasNoIndex: /noindex/i.test(html),
  };
}

async function main() {
  const endpoints = {};
  for (const ep of [
    "/robots.txt",
    "/sitemap.xml",
    "/opengraph-image",
    "/q/dental-network-brands-affordable/opengraph-image",
    "/item/H1100/opengraph-image",
  ]) {
    endpoints[ep] = (await fetch(`${BASE_URL}${ep}`)).status;
  }

  const ssrChecks = {};
  for (const route of ROUTES) {
    ssrChecks[route] = await auditFirstHtml(route);
  }

  const browser = await chromium.launch();
  const viewportResults = [];

  for (const route of ROUTES) {
    for (const vp of VIEWPORTS) {
      const page = await browser.newPage({
        viewport: { width: vp.width, height: vp.height },
      });
      await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle" });
      const metrics = await page.evaluate(() => {
        const overflowPx = Math.max(
          0,
          document.documentElement.scrollWidth - document.documentElement.clientWidth
        );
        const h1 = document.querySelector("h1");
        const h1FontPx = h1 ? parseFloat(getComputedStyle(h1).fontSize) : 0;
        const bodyFontPx = parseFloat(getComputedStyle(document.body).fontSize);
        const tapBtns = Array.from(document.querySelectorAll(".tap-btn"));
        const minTapBtnPx = tapBtns.length
          ? Math.min(...tapBtns.map((el) => Math.round(el.getBoundingClientRect().height)))
          : 48;
        return { overflowPx, h1FontPx, bodyFontPx, minTapBtnPx };
      });
      viewportResults.push({ route, viewport: vp.name, ...metrics });
      await page.close();
    }
  }

  await browser.close();
  console.log(JSON.stringify({ endpoints, ssrChecks, viewportResults }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
