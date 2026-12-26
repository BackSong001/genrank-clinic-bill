import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("@playwright/test");

const BASE_URL = process.env.AUDIT_URL || "http://127.0.0.1:3130";
const TMP_DIR = "/tmp/clinic-bill-screens";
const OUT_PATH = path.resolve("docs/screens.png");

async function main() {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });

  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });

  // 1. Home receipt summary + dual SVG ruler
  await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(TMP_DIR, "01-home.png") });

  // 2. Live HIRA non-payment lookup (real 330 hospitals!)
  await page.getByRole("button", { name: "비급여 금액 조회" }).click();
  await page.getByText("견적장 담기").first().waitFor({ state: "visible", timeout: 15_000 });
  await page.getByRole("heading", { name: /건강보험심사평가원/ }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(TMP_DIR, "02-hira.png") });

  // 3. Question detail /q/dental-network-brands-affordable
  await page.goto(`${BASE_URL}/q/dental-network-brands-affordable`, {
    waitUntil: "networkidle",
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(TMP_DIR, "03-question.png") });

  // 4. HIRA item detail /item/H1100
  await page.goto(`${BASE_URL}/item/H1100`, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(TMP_DIR, "04-item.png") });

  await browser.close();

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      path.join(TMP_DIR, "01-home.png"),
      "-i",
      path.join(TMP_DIR, "02-hira.png"),
      "-i",
      path.join(TMP_DIR, "03-question.png"),
      "-i",
      path.join(TMP_DIR, "04-item.png"),
      "-filter_complex",
      "[0:v]scale=390:844:flags=lanczos,pad=414:868:12:12:color=#D6D3CD[a];" +
        "[1:v]scale=390:844:flags=lanczos,pad=414:868:12:12:color=#D6D3CD[b];" +
        "[2:v]scale=390:844:flags=lanczos,pad=414:868:12:12:color=#D6D3CD[c];" +
        "[3:v]scale=390:844:flags=lanczos,pad=414:868:12:12:color=#D6D3CD[d];" +
        "[a][b][c][d]hstack=inputs=4,pad=iw+32:ih+32:16:16:color=#FAF9F6",
      "-frames:v",
      "1",
      "-update",
      "1",
      OUT_PATH,
    ],
    { stdio: "inherit" }
  );

  const stat = fs.statSync(OUT_PATH);
  console.log(`Saved ${OUT_PATH} (${Math.round(stat.size / 1024)} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
