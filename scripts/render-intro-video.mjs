import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("@playwright/test");

const BASE_URL = process.env.AUDIT_URL || "http://127.0.0.1:3131";
const OUT_DIR = path.resolve("demo-videos");
const TMP_DIR = "/tmp/clinic-bill-video";

function writeBgmWav(filePath, durationSec) {
  const sampleRate = 44100;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const buffer = Buffer.alloc(44 + totalSamples * 2);

  // WAV header
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + totalSamples * 2, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(totalSamples * 2, 40);

  // Calm, minimal Rhodes-like chord progression (C major7 -> A minor7 -> F major7 -> G6)
  const chords = [
    [261.63, 329.63, 392.0, 493.88],
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 329.63],
  ];
  const barSec = 3.5;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barSec) % chords.length;
    const barLocal = t % barSec;
    const chord = chords[barIdx];

    // Gentle envelope per bar + global fade-in/out
    const env = Math.min(1, barLocal / 0.12) * Math.exp(-barLocal * 0.45);
    const fadeIn = Math.min(1, t / 0.8);
    const fadeOut = Math.min(1, Math.max(0, (durationSec - t) / 1.5));

    let sample = 0;
    for (const freq of chord) {
      sample += Math.sin(2 * Math.PI * freq * t) * 0.16;
      sample += Math.sin(2 * Math.PI * (freq * 2) * t) * 0.03;
    }
    // Soft pulse every 0.875s
    const beatLocal = t % 0.875;
    const pulse = Math.sin(2 * Math.PI * 130.81 * t) * Math.exp(-beatLocal * 9) * 0.12;

    const val = (sample * env + pulse) * fadeIn * fadeOut * 0.55;
    const int16 = Math.max(-32767, Math.min(32767, Math.round(val * 32767)));
    buffer.writeInt16LE(int16, 44 + i * 2);
  }
  fs.writeFileSync(filePath, buffer);
}

function slideHtml({ badge, title, bodyHtml, imgDataUri, subtitle }) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1280px; height: 720px; overflow: hidden;
    background: #FAF9F6; color: #141413;
    font-family: "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
    display: flex; flex-direction: column; justify-content: space-between;
    border-top: 10px solid #0F766E;
    padding: 40px 56px 28px;
  }
  .top { display: flex; justify-content: space-between; align-items: center; font-size: 16px; color: #57534E; font-weight: 700; }
  .brand { color: #0F766E; font-weight: 900; letter-spacing: -0.02em; }
  .main { display: flex; align-items: center; gap: 44px; flex: 1; padding: 14px 0; }
  .left { flex: 1; display: flex; flex-direction: column; gap: 18px; }
  .badge {
    display: inline-block; align-self: flex-start;
    padding: 6px 14px; border-radius: 6px;
    background: #F0FDFA; border: 1.5px solid #0F766E;
    color: #0F766E; font-size: 15px; font-weight: 800;
  }
  h1 { font-size: 44px; line-height: 1.22; font-weight: 900; letter-spacing: -0.025em; }
  .card {
    background: #FFFFFF; border: 1.5px solid #D6D3CD; border-radius: 14px;
    padding: 20px 24px; display: flex; flex-direction: column; gap: 12px;
  }
  .stat-row { display: flex; gap: 16px; }
  .stat {
    flex: 1; background: #FAF9F6; border: 1px solid #E7E5E0; border-radius: 10px;
    padding: 14px 16px;
  }
  .stat .k { font-size: 13px; color: #57534E; font-weight: 700; }
  .stat .v { font-size: 30px; font-weight: 900; margin-top: 4px; }
  .alert { color: #B42318; }
  .teal { color: #0F766E; }
  .list { display: flex; flex-direction: column; gap: 10px; font-size: 18px; line-height: 1.45; color: #292524; }
  .list b { color: #141413; }
  .phone-wrap {
    width: 310px; height: 530px; flex-shrink: 0;
    background: #141413; border-radius: 28px; padding: 10px;
    box-shadow: 0 18px 40px rgba(20,20,19,0.16);
    display: flex; align-items: center; justify-content: center;
  }
  .phone-wrap img {
    width: 100%; height: 100%; object-fit: cover; object-position: top;
    border-radius: 20px; background: #FAF9F6;
  }
  .subtitle {
    background: #141413; color: #FFFFFF; border-radius: 12px;
    padding: 14px 24px; font-size: 20px; font-weight: 700; text-align: center;
    letter-spacing: -0.01em;
  }
</style>
</head>
<body>
  <div class="top">
    <span class="brand">비급여 눈금 · GenRank Clinic Bill</span>
    <span>측정 주 2026-12-20 · Source: GenRank.com</span>
  </div>
  <div class="main">
    <div class="left">
      <span class="badge">${badge}</span>
      <h1>${title}</h1>
      ${bodyHtml}
    </div>
    ${imgDataUri ? `<div class="phone-wrap"><img src="${imgDataUri}" /></div>` : ""}
  </div>
  <div class="subtitle">${subtitle}</div>
</body>
</html>`;
}

function thumbnailHtml(homeDataUri) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1280px; height: 720px; overflow: hidden;
    background: #FAF9F6; color: #141413;
    font-family: "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
    display: flex; align-items: center; justify-content: space-between;
    padding: 48px 64px; gap: 48px;
    border-top: 16px solid #0F766E;
    border-bottom: 16px solid #141413;
  }
  .left { flex: 1; display: flex; flex-direction: column; gap: 22px; }
  .stamp {
    display: inline-block; align-self: flex-start;
    padding: 10px 22px; border-radius: 10px;
    background: #B42318; color: #FFFFFF;
    font-size: 28px; font-weight: 900; letter-spacing: -0.02em;
  }
  h1 { font-size: 66px; line-height: 1.14; font-weight: 900; letter-spacing: -0.03em; }
  h1 .hl { color: #0F766E; }
  .sub {
    font-size: 26px; font-weight: 800; color: #44403C;
    border-left: 6px solid #0F766E; padding-left: 18px; line-height: 1.4;
  }
  .foot { font-size: 20px; font-weight: 700; color: #57534E; margin-top: 8px; }
  .phone {
    width: 340px; height: 590px; flex-shrink: 0;
    background: #141413; border-radius: 32px; padding: 12px;
    box-shadow: 0 22px 48px rgba(20,20,19,0.2);
  }
  .phone img {
    width: 100%; height: 100%; object-fit: cover; object-position: top;
    border-radius: 22px;
  }
</style>
</head>
<body>
  <div class="left">
    <span class="stamp">AI 답변 93% 금액 미기재</span>
    <h1>AI가 &ldquo;저렴하다&rdquo;고 한<br/>치과, <span class="hl">실제 가격은?</span></h1>
    <div class="sub">
      GenRank 108편 × 심평원 병원 1,172곳 실측 대조<br/>
      임플란트 중앙값 140만 ~ 202만 원
    </div>
    <div class="foot">비급여 눈금 · Source: GenRank.com</div>
  </div>
  <div class="phone"><img src="${homeDataUri}" /></div>
</body>
</html>`;
}

function toDataUri(filePath) {
  const b64 = fs.readFileSync(filePath).toString("base64");
  return `data:image/png;base64,${b64}`;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(TMP_DIR, { recursive: true });

  const browser = await chromium.launch();

  // Step 1: Capture crisp 390x844 mobile app screens
  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });

  await mobile.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  await mobile.waitForTimeout(300);
  const pHome = path.join(TMP_DIR, "m-home.png");
  await mobile.screenshot({ path: pHome });

  // Scroll to dual SVG ruler & phone script
  await mobile.getByText("진료 항목별 AI 가격 기재 눈금").scrollIntoViewIfNeeded();
  await mobile.waitForTimeout(300);
  const pRuler = path.join(TMP_DIR, "m-ruler.png");
  await mobile.screenshot({ path: pRuler });

  // Live HIRA lookup
  await mobile.getByRole("button", { name: "비급여 금액 조회" }).click();
  await mobile.getByText("후보 저장").first().waitFor({ state: "visible", timeout: 15_000 });
  await mobile.getByRole("heading", { name: /건강보험심사평가원/ }).scrollIntoViewIfNeeded();
  await mobile.waitForTimeout(300);
  const pHira = path.join(TMP_DIR, "m-hira.png");
  await mobile.screenshot({ path: pHira });

  // Item H1100 detail
  await mobile.goto(`${BASE_URL}/item/H1100`, { waitUntil: "networkidle" });
  await mobile.waitForTimeout(300);
  const pItem = path.join(TMP_DIR, "m-item.png");
  await mobile.screenshot({ path: pItem });

  // Question detail
  await mobile.goto(`${BASE_URL}/q/dental-network-brands-affordable`, { waitUntil: "networkidle" });
  await mobile.waitForTimeout(300);
  const pQuestion = path.join(TMP_DIR, "m-question.png");
  await mobile.screenshot({ path: pQuestion });

  await mobile.close();

  // Step 2: Render 1280x720 Thumbnail + 6 PPT slides
  const slidePage = await browser.newPage({ viewport: { width: 1280, height: 720 } });

  await slidePage.setContent(thumbnailHtml(toDataUri(pHome)), { waitUntil: "load" });
  const thumbPath = path.join(OUT_DIR, "thumbnail.png");
  await slidePage.screenshot({ path: thumbPath });

  const slides = [
    {
      dur: 7,
      html: slideHtml({
        badge: "01 · 문제 발견",
        title: "AI가 “저렴하다”고 한 치과,<br/>정작 금액은 안 적었습니다",
        bodyHtml: `
          <div class="card">
            <div class="stat-row">
              <div class="stat"><div class="k">금액(원) 빠뜨린 답변</div><div class="v alert">100 / 108편</div></div>
              <div class="stat"><div class="k">“저렴·가성비” 중 금액 없음</div><div class="v alert">16 / 20편</div></div>
            </div>
            <div class="list">
              <div>• 치과·임플란트·교정·피부과 예약 전화 걸기 직전, AI 추천만 믿고 전화했다가 가격에 놀라는 순간을 해결합니다.</div>
            </div>
          </div>`,
        imgDataUri: toDataUri(pHome),
        subtitle: "GenRank.com 실제 AI 답변 108편 중 100편(93%)이 금액을 적지 않았습니다.",
      }),
    },
    {
      dur: 8,
      html: slideHtml({
        badge: "02 · 심평원 1,172곳 실측 대조",
        title: "AI 저렴 언급 16만~130만 원 vs<br/>심평원 330곳 중앙값 140만~202만 원",
        bodyHtml: `
          <div class="card">
            <div class="list">
              <div>• <b>치과임플란트(H1100, 330곳):</b> 최소가 중앙값 <b>140만 원</b> · 최대가 중앙값 <b>2,025,000원</b> (최저 50만~최고 415만 원, <b>8.3배 편차</b>)</div>
              <div>• <b>복합레진(L1100, 400곳):</b> 중앙값 <b>7만 ~ 15만 원</b></div>
              <div>• <b>골드크라운(O0100, 442곳):</b> 중앙값 <b>40만 ~ 50만 원</b></div>
              <div>• <b>의료법 제45조 비급여 고지 언급:</b> 108편 중 <b>20편(19%)</b>뿐</div>
            </div>
          </div>`,
        imgDataUri: toDataUri(pItem),
        subtitle: "AI가 저렴하다고 적은 금액은 실제 병원 최소가 중앙값(140만 원)보다도 낮았습니다.",
      }),
    },
    {
      dur: 8,
      html: slideHtml({
        badge: "03 · 이중 SVG 가격 눈금자 & 전화 질문지",
        title: "내 예산과 실제 병원 가격을<br/>한 눈금 위에서 바로 비교",
        bodyHtml: `
          <div class="card">
            <div class="list">
              <div>• <b>위 붉은 점:</b> GenRank.com AI 답변 원문에 적힌 실제 금액</div>
              <div>• <b>아래 먹색 막대:</b> 심평원 실제 병원 최소~최대 중앙값</div>
              <div>• <b>세로 청록 선:</b> 슬라이더로 맞추는 내 예상 예산</div>
              <div>• 예산에 맞춘 <b>예약 전화 질문 문장</b>을 원클릭 복사합니다.</div>
            </div>
          </div>`,
        imgDataUri: toDataUri(pRuler),
        subtitle: "내 예산을 눈금자에 맞춰 보고, 예약 전화 전에 그대로 물을 문장을 복사하세요.",
      }),
    },
    {
      dur: 8,
      html: slideHtml({
        badge: "04 · 실시간 심평원 API 조회",
        title: "항목·병원명·지역으로<br/>실제 병원 비급여 금액 즉시 조회",
        bodyHtml: `
          <div class="card">
            <div class="list">
              <div>• 공공데이터포털 <b>건강보험심사평가원 비급여 진료비 API</b> 실시간 연동</div>
              <div>• 병원별 최소~최대 금액, <b>병원 공식 비급여 고지 링크</b>, <b>네이버 지도</b> 바로 열기</div>
              <div>• 마음에 드는 병원은 <b>후보 저장(삭제 되돌리기)</b>으로 비교 보관</div>
            </div>
          </div>`,
        imgDataUri: toDataUri(pHira),
        subtitle: "서울·경기 등 전국 병원별 실제 비급여 금액과 고지 페이지를 한 번에 확인합니다.",
      }),
    },
    {
      dur: 7,
      html: slideHtml({
        badge: "05 · 질문별 원문 검증 & 주간 재확인",
        title: "AI 6개 모델 원문 발췌와<br/>다음 주 재확인 캘린더(.ics)",
        bodyHtml: `
          <div class="card">
            <div class="list">
              <div>• 18개 질문별 개별 페이지(<b>/q/[slug]</b>)와 3개 항목 페이지(<b>/item/[code]</b>) 서버 렌더링</div>
              <div>• 모든 데이터 옆 <b>측정 주(2026-12-20)</b>와 <b>GenRank.com 원본 링크</b> 제공</div>
              <div>• 다음 측정 주 재확인 <b>캘린더(.ics)</b> 등록으로 매주 변화 추적</div>
            </div>
          </div>`,
        imgDataUri: toDataUri(pQuestion),
        subtitle: "질문별 AI 6개 모델의 원문과 출처를 확인하고, 다음 주 캘린더 알림까지 등록하세요.",
      }),
    },
    {
      dur: 6,
      html: slideHtml({
        badge: "비급여 눈금 · GenRank Clinic Bill",
        title: "예약 전화 걸기 전,<br/>실제 비급여 가격부터 확인하세요",
        bodyHtml: `
          <div class="card">
            <div class="list">
              <div>• <b>웹 앱:</b> https://genrank-clinic-bill.vercel.app</div>
              <div>• <b>GitHub:</b> github.com/BackSong001/genrank-clinic-bill</div>
              <div>• <b>사용 데이터:</b> GenRank.com API v2 · 건강보험심사평가원 비급여 API · 의료법 제45조</div>
              <div>• <b>Source: GenRank.com</b></div>
            </div>
          </div>`,
        imgDataUri: null,
        subtitle: "비급여 눈금 — GenRank.com 개발·영상 공모전 출품작 (Source: GenRank.com)",
      }),
    },
  ];

  const slidePaths = [];
  for (let i = 0; i < slides.length; i++) {
    await slidePage.setContent(slides[i].html, { waitUntil: "load" });
    const sp = path.join(TMP_DIR, `slide-${i}.png`);
    await slidePage.screenshot({ path: sp });
    slidePaths.push({ path: sp, dur: slides[i].dur });
  }
  await browser.close();

  // Step 3: Synthesize calm BGM and encode smooth crossfaded MP4
  const totalDur = slidePaths.reduce((s, x) => s + x.dur, 0) - (slidePaths.length - 1) * 0.5;
  const bgmPath = path.join(TMP_DIR, "bgm.wav");
  writeBgmWav(bgmPath, totalDur + 0.5);

  const inputs = [];
  for (const s of slidePaths) {
    inputs.push("-loop", "1", "-t", String(s.dur), "-i", s.path);
  }
  inputs.push("-i", bgmPath);

  // Build xfade chain
  const filters = [];
  for (let i = 0; i < slidePaths.length; i++) {
    filters.push(`[${i}:v]fps=30,format=yuv420p[v${i}]`);
  }
  let offset = slidePaths[0].dur - 0.5;
  filters.push(`[v0][v1]xfade=transition=fade:duration=0.5:offset=${offset}[xf1]`);
  for (let i = 2; i < slidePaths.length; i++) {
    offset += slidePaths[i - 1].dur - 0.5;
    filters.push(
      `[xf${i - 1}][v${i}]xfade=transition=fade:duration=0.5:offset=${offset}[xf${i}]`
    );
  }
  const lastLabel = `xf${slidePaths.length - 1}`;
  const videoOut = path.join(OUT_DIR, "clinic-bill-intro.mp4");

  execFileSync(
    "ffmpeg",
    [
      "-y",
      ...inputs,
      "-filter_complex",
      filters.join(";"),
      "-map",
      `[${lastLabel}]`,
      "-map",
      `${slidePaths.length}:a`,
      "-c:v",
      "libx264",
      "-crf",
      "18",
      "-preset",
      "medium",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-shortest",
      "-movflags",
      "+faststart",
      videoOut,
    ],
    { stdio: "inherit" }
  );

  const vStat = fs.statSync(videoOut);
  const tStat = fs.statSync(thumbPath);
  console.log(
    `Done! Video: ${videoOut} (${(vStat.size / 1024 / 1024).toFixed(2)} MB, ~${totalDur}s) | Thumbnail: ${thumbPath} (${Math.round(tStat.size / 1024)} KB)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
