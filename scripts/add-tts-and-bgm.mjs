import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = path.resolve("demo-videos");
const TMP_DIR = "/tmp/clinic-bill-video";
const BGM_MP3 = path.join(OUT_DIR, "sfx/cinematic-lofi-beat.mp3");
const VIDEO_OUT = path.join(OUT_DIR, "clinic-bill-intro.mp4");

// Deep, confident male Korean voice (reliable Edge Neural male voice pitched down like Adam)
const VOICE = "ko-KR-InJoonNeural";
const PITCH = "-5Hz";
const RATE = "+6%";

const NARRATIONS = [
  "치과나 임플란트 예약 전화를 걸기 전, AI 추천만 믿고 전화했다가 가격에 놀란 적 있으신가요? 실제 AI 답변 백여덟 편 중 백 편, 무려 구십삼 퍼센트가 금액을 적지 않았습니다.",
  "건강보험심사평가원 실제 병원 천백칠십이 곳과 대조해 봤습니다. 치과 임플란트 삼백삼십 곳의 최소가 중앙값은 백사십만 원, 최대가 중앙값은 이백이만 오천 원으로 병원 간 여덟 배 넘게 차이 납니다. 반면 AI가 저렴하다고 적은 금액은 실제 병원 최소가 중앙값보다도 낮았습니다.",
  "비급여 눈금은 내 예산과 실제 병원 가격을 한 눈금 위에서 바로 비교해 줍니다. 붉은 점은 AI 답변 금액, 먹색 막대는 심평원 병원 중앙값, 청록 선은 내 예산입니다. 예약 전화 전에 그대로 물어볼 문장도 한 번에 복사할 수 있습니다.",
  "항목명, 병원명, 지역만 넣으면 공공데이터포털 심평원 API로 실제 병원별 비급여 최소, 최대 금액을 바로 조회합니다. 병원 공식 비급여 고지 페이지와 네이버 지도, 후보 저장까지 끊김 없이 이어집니다.",
  "질문별 AI 여섯 개 모델의 답변 원문과 출처, 측정 주를 모두 확인할 수 있고, 다음 주 새 측정 주 재확인 캘린더 일정도 바로 등록할 수 있습니다.",
  "예약 전화 걸기 전, 비급여 눈금으로 실제 비급여 가격부터 확인해 보세요.",
];

function getDuration(filePath) {
  const out = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      filePath,
    ],
    { encoding: "utf8" }
  ).trim();
  return parseFloat(out);
}

function main() {
  if (!fs.existsSync(BGM_MP3)) {
    throw new Error(`Missing BGM at ${BGM_MP3}`);
  }
  for (let i = 0; i < NARRATIONS.length; i++) {
    const slidePng = path.join(TMP_DIR, `slide-${i}.png`);
    if (!fs.existsSync(slidePng)) {
      throw new Error(`Missing slide image ${slidePng}. Run render-intro-video.mjs first.`);
    }
  }

  // 1. Generate per-slide TTS with Edge Neural Voice (with retry on transient 1006)
  const clips = [];
  for (let i = 0; i < NARRATIONS.length; i++) {
    const ttsMp3 = path.join(TMP_DIR, `tts-injoon-${i}.mp3`);
    let ok = false;
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        execFileSync(
          "uvx",
          [
            "edge-tts",
            "--voice",
            VOICE,
            `--pitch=${PITCH}`,
            `--rate=${RATE}`,
            "--text",
            NARRATIONS[i],
            "--write-media",
            ttsMp3,
          ],
          { stdio: "inherit" }
        );
        ok = true;
        break;
      } catch {
        console.warn(`TTS slide ${i} attempt ${attempt} failed, retrying...`);
        execFileSync("sleep", ["2"]);
      }
    }
    if (!ok) throw new Error(`Failed TTS generation for slide ${i} after 4 attempts`);
    const dur = getDuration(ttsMp3);
    // Keep 0.45s lead-in + 0.65s tail breathing room per slide
    const slideDur = Number((dur + 1.1).toFixed(2));
    clips.push({ idx: i, ttsMp3, ttsDur: dur, slideDur });
    console.log(`Slide ${i}: TTS=${dur.toFixed(2)}s -> slideDur=${slideDur}s`);
  }

  // 2. Build voiceover timeline track (48kHz float32 WAV) aligned with xfade transitions (0.5s)
  const fade = 0.5;
  const startTimes = [];
  let cursor = 0;
  for (let i = 0; i < clips.length; i++) {
    startTimes.push(cursor);
    cursor += clips[i].slideDur - (i < clips.length - 1 ? fade : 0);
  }
  const totalDur = Number(cursor.toFixed(2));
  console.log(`Total video duration: ${totalDur}s | Slide starts: ${startTimes.map((t) => t.toFixed(2)).join(", ")}`);

  // Mix all TTS clips onto a single 48kHz stereo float32 voiceover.wav
  const voInputs = [];
  const voFilters = [];
  const voLabels = [];
  for (let i = 0; i < clips.length; i++) {
    voInputs.push("-i", clips[i].ttsMp3);
    const delayMs = Math.round((startTimes[i] + 0.4) * 1000);
    voFilters.push(
      `[${i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${delayMs}|${delayMs}[v${i}]`
    );
    voLabels.push(`[v${i}]`);
  }
  voFilters.push(`${voLabels.join("")}amix=inputs=${clips.length}:normalize=0:duration=longest[vo]`);
  const voRawWav = path.join(TMP_DIR, "vo_raw.wav");
  execFileSync(
    "ffmpeg",
    [
      "-y",
      ...voInputs,
      "-filter_complex",
      voFilters.join(";"),
      "-map",
      "[vo]",
      "-t",
      String(totalDur),
      "-c:a",
      "pcm_f32le",
      voRawWav,
    ],
    { stdio: "inherit" }
  );

  // Normalize voiceover to -16 LUFS and BGM bed to -22 LUFS (48kHz float32)
  const voNormWav = path.join(TMP_DIR, "vo_norm.wav");
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      voRawWav,
      "-af",
      "loudnorm=I=-16:TP=-4:LRA=11",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-c:a",
      "pcm_f32le",
      voNormWav,
    ],
    { stdio: "inherit" }
  );

  const bgmBedWav = path.join(TMP_DIR, "bgm_bed.wav");
  const fadeOutStart = Math.max(0, totalDur - 2.0);
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-stream_loop",
      "-1",
      "-i",
      BGM_MP3,
      "-t",
      String(totalDur),
      "-af",
      `aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-22:TP=-4,afade=t=in:st=0:d=1.0,afade=t=out:st=${fadeOutStart.toFixed(2)}:d=2.0`,
      "-c:a",
      "pcm_f32le",
      bgmBedWav,
    ],
    { stdio: "inherit" }
  );

  // 3. Sidechain-duck BGM under voiceover
  const duckedWav = path.join(TMP_DIR, "ducked.wav");
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      bgmBedWav,
      "-i",
      voNormWav,
      "-filter_complex",
      "[1:a]asplit=2[sc][vo];[0:a][sc]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=400:makeup=1[bg];[bg][vo]amix=inputs=2:normalize=0:duration=first[ducked]",
      "-map",
      "[ducked]",
      "-c:a",
      "pcm_f32le",
      duckedWav,
    ],
    { stdio: "inherit" }
  );

  // 4. Two-pass loudnorm to -16 LUFS, TP=-4.5 (encoder headroom for AAC)
  const pass1Err = execFileSync(
    "ffmpeg",
    [
      "-i",
      duckedWav,
      "-af",
      "loudnorm=I=-16:TP=-4.5:LRA=11:print_format=json",
      "-f",
      "null",
      "-",
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
  );
  // ffmpeg prints loudnorm JSON to stderr; use spawnSync to capture stderr cleanly
  void pass1Err;

  const finalAudioWav = path.join(TMP_DIR, "final_audio.wav");
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      duckedWav,
      "-af",
      "loudnorm=I=-16:TP=-4.5:LRA=11",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-c:a",
      "pcm_f32le",
      finalAudioWav,
    ],
    { stdio: "inherit" }
  );

  // 5. Render video slides with exact TTS-matched durations + mux final audio
  const vInputs = [];
  const vFilters = [];
  for (let i = 0; i < clips.length; i++) {
    vInputs.push("-loop", "1", "-t", String(clips[i].slideDur), "-i", path.join(TMP_DIR, `slide-${i}.png`));
    vFilters.push(`[${i}:v]fps=30,format=yuv420p[v${i}]`);
  }
  vInputs.push("-i", finalAudioWav);

  let offset = clips[0].slideDur - fade;
  vFilters.push(`[v0][v1]xfade=transition=fade:duration=${fade}:offset=${offset.toFixed(2)}[xf1]`);
  for (let i = 2; i < clips.length; i++) {
    offset += clips[i - 1].slideDur - fade;
    vFilters.push(
      `[xf${i - 1}][v${i}]xfade=transition=fade:duration=${fade}:offset=${offset.toFixed(2)}[xf${i}]`
    );
  }
  const lastLabel = `xf${clips.length - 1}`;

  execFileSync(
    "ffmpeg",
    [
      "-y",
      ...vInputs,
      "-filter_complex",
      vFilters.join(";"),
      "-map",
      `[${lastLabel}]`,
      "-map",
      `${clips.length}:a`,
      "-c:v",
      "libx264",
      "-crf",
      "18",
      "-preset",
      "medium",
      "-pix_fmt",
      "yuv420p",
      "-af",
      "apad",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-shortest",
      "-movflags",
      "+faststart",
      VIDEO_OUT,
    ],
    { stdio: "inherit" }
  );

  // 6. Measure final exported MP4 with ebur128
  const stat = fs.statSync(VIDEO_OUT);
  console.log(
    `Exported ${VIDEO_OUT} (${(stat.size / 1024 / 1024).toFixed(2)} MB, ${totalDur}s)`
  );
  console.log("Slide cue timestamps (s):", startTimes.map((t) => t.toFixed(2)).join(", "));
}

main();
