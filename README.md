# 비급여 눈금 (GenRank Clinic Bill)

**누가 언제:** 치과·임플란트·치아교정·피부과 예약 전화를 걸기 직전, AI가 추천한 병원 답변에 실제 비급여 금액이 빠져 있어 얼마가 나올지 모르는 사람.

- **배포 주소:** https://genrank-clinic-bill.vercel.app
- **저장소:** https://github.com/BackSong001/genrank-clinic-bill
- **출처:** Source: GenRank.com

![모바일 390x844 실측 화면 4종](./docs/screens.png)

---

## 첫 화면에서 스크롤 없이 바로 하는 일 (`docs/phone-check.md`)

설명이나 통계 표보다 **바로 쓰는 도구**를 최상단에 놓았습니다. `360×800` 작은 휴대폰 화면에서도 제목(`38px`) → 진료 항목 → 견적 금액 입력(`375px`) → **심평원 330곳 백분위 영수증 도장(`439px`)** → **이중 SVG 눈금자(`636px`)** → **예약 전화 질문 복사 버튼(`795px`)**까지 스크롤 없이 한 화면에 들어옵니다.

1. **방금 들은 견적 백분위 영수증 도장 (`evaluateQuoteAgainstHira`):** 들은 금액(예: `99만 원` 또는 `250만 원`)을 입력하면 심평원 실제 병원 1,172곳 정렬 분포(`sortedMinPrices`, `sortedMaxPrices`)에서 정확히 **상위/하위 몇 %**인지 판정하고, **`판정 영수증 공유`** 버튼으로 바로 공유합니다.
2. **이중 SVG 가격 눈금자:** 위 붉은 점(GenRank AI 답변 원문 금액), 아래 먹색 막대(심평원 실제 병원 최소~최대 중앙값), 세로 청록 선(내 견적)을 한 눈금 위에서 대조합니다.
3. **심평원 실시간 병원 조회 (`/api/hira`) & 내 병원 견적장 (`localStorage`):** 병원을 **견적장 담기**로 저장해 두었다가, **전화·상담 후 다시 열어 실제 들은 견적 금액을 적으면** 해당 병원의 심평원 공개 최소~최대 범위와 바로 대조해 줍니다. 다음 주 새 측정 주(`GET /runs`)가 열리면 `"새 측정 주!"` 배지와 `.ics` 캘린더 알림으로 재방문을 이어 줍니다.

---

## 데이터에서 찾아낸 것 (`2026-12-20`, GenRank 답변 108편 × 심평원 병원 1,172곳)

- **금액(`원`)을 빠뜨린 답변 `100 / 108편` (`93%`):** 구체적 금액을 적은 답변은 단 **8편**뿐입니다.
- **&ldquo;저렴·가성비·합리적&rdquo;이라고 적은 답변 `20편` 중 `16편` (`80%`)은 금액 미기재:** 저렴하다고 말하면서도 정작 얼마인지 적지 않았습니다.
- **심평원 치과임플란트(`H1100`, 330곳):** 최소가 중앙값 **`140만 원`**, 최대가 중앙값 **`2,025,000원`**(`50만 원 ~ 4,159,690원`, **8.3배** 차이). `dental-network-brands-affordable`에서 AI가 "저렴하다"며 적은 금액(`16만~130만 원`)은 심평원 330곳 최소가 중앙값보다 전부 낮습니다.
- **복합레진(`L1100`, 400곳):** 중앙값 `7만~15만 원` / **골드크라운(`O0100`, 442곳):** 중앙값 `40만~50만 원`.
- **비급여 고지·심평원 언급 `20 / 108편` (`19%`):** 의료법 제45조 기준.

---

## 쓴 GenRank.com API v2, 주간 자동 갱신 및 외부 API

| 경로 / 함수 | 호출 API | 쓰임 |
| --- | --- | --- |
| `fetchLatestRunWeek()` (`src/lib/genrank.ts`) | `GET /api/v2/runs?language=ko` | 6시간 TTL + `ETag`로 최신 `week_start` 자동 확인, 새 주 감지 시 캐시 자동 무효화 |
| `fetchLiveQuestion()`, `/api/question/[slug]`, `/q/[slug]` | `GET /api/v2/questions/{slug}/results?language=ko` | 새 측정 주 자동 갱신 + 10초 타임아웃 + 스냅샷 폴백 |
| `scripts/refresh-genrank.mjs` | `GET /categories/{key}/questions`, `/questions/{slug}/results` | 18개 질문 · 108편 원문 집계 (`src/data/genrank-measured.json`) |
| `scripts/refresh-hira.mjs`, `GET /api/hira` | `GET apis.data.go.kr/B551182/nonPaymentDamtInfoService/getNonPaymentItemHospList` | 심평원 실제 병원 1,172곳 비급여 최소~최대 분포 및 병원 고지 URL 조회 |

---

## 검색 노출·디자인·안정성

- **검색 노출:** 홈(`/`), 질문 18개(`/q/[slug]`), 비급여 항목 3개(`/item/H1100`, `/item/L1100`, `/item/O0100`) 모두 SSR하며 `generateMetadata`, 동적 `1200×630` `opengraph-image.tsx`, `/robots.txt`, `/sitemap.xml`을 제공합니다.
- **디자인 & 모바일 실측:** 진료비 영수증 메타포(`#FAF9F6` / `#141413` 17.6:1 / `#0F766E` / `#B42318`). `360/390/430px` 9칸 가로 넘침 `0px`, 첫 화면 Y좌표 실측 표는 [docs/phone-check.md](./docs/phone-check.md), 4화면 캡처는 [docs/screens.png](./docs/screens.png)에 있습니다.
- **보안 및 오류 처리 5종:** `GENRANKAPI_KEY`, `HIRA_API_KEY`는 서버 환경변수에서만 읽으며, 느린 응답(타임아웃)·한도 초과(`429`)·API 오류(`5xx`)·빈 결과·키 미설정 5종을 화면에 안내합니다.

---

## 실행 및 검증

```bash
npm install
cp .env.example .env
# .env에 GENRANKAPI_KEY, HIRA_API_KEY 입력

npm run dev          # 로컬 실행 (http://localhost:3000)
npm test             # Vitest 단위 테스트 (6/6 통과)
npm run lint         # ESLint 검사
npm run build        # 프로덕션 빌드
npm run refresh      # GenRank.com API v2 새 측정 주 갱신
npm run refresh:hira # 심평원 1,172곳 분포 벤치마크 갱신
```

## 쓴 도구 및 출처
- **Antigravity (Google DeepMind) — Gemini:** 기획, 코드, 테스트, 모바일 실측·시연 영상 스크립트 작성
- **GenRank.com API v2**, **공공데이터포털 건강보험심사평가원 비급여 진료비 정보조회서비스**, **의료법 제45조**

**Source: GenRank.com**
