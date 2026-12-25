# 비급여 눈금 (GenRank Clinic Bill)

**누가 언제:** 치과·임플란트·치아교정·피부과 예약 전화를 걸기 직전, AI가 추천한 병원 답변에 실제 비급여 금액이 빠져 있어 얼마가 나올지 모르는 사람.

- **배포 주소:** https://genrank-clinic-bill.vercel.app
- **저장소:** https://github.com/BackSong001/genrank-clinic-bill
- **출처:** Source: GenRank.com

![모바일 390x844 실측 화면 4종](./docs/screens.png)

---

## 데이터에서 찾아낸 것 (`2026-12-20`, GenRank 답변 108편 × 심평원 병원 1,172곳)

GenRank.com API v2의 치과(`services-health-dental`), 임플란트(`services-health-implant`), 치아교정(`services-health-orthodontics`), 피부과(`services-health-dermatology`) 질문 18개·답변 108편(`src/data/genrank-measured.json`)을 건강보험심사평가원 실제 병원 1,172곳 비급여 공개 자료(`src/data/hira-benchmark.json`)와 대조했습니다.

- **금액(`원`)을 빠뜨린 답변 `100 / 108편` (`93%`):** 구체적 금액을 적은 답변은 단 **8편**뿐입니다.
- **&ldquo;저렴·가성비·합리적&rdquo;이라고 적은 답변 `20편` 중 `16편` (`80%`)은 금액 미기재:** 저렴하다고 말하면서도 정작 얼마인지 적지 않았습니다.
- **심평원 치과임플란트(`H1100`) 실제 병원 330곳과 대조:** 실제 병원 최소가 중앙값 **`140만 원`**, 최대가 중앙값 **`2,025,000원`**(`50만 원 ~ 4,159,690원`, 병원 간 **8.3배** 차이). 그런데 `dental-network-brands-affordable`에서 AI가 "저렴하다"며 적은 금액(`16만~130만 원`)은 **심평원 330곳 최소가 중앙값(`140만 원`)보다 전부 낮습니다.**
- **복합레진(`L1100`, 400곳):** 최소가 중앙값 `7만 원`, 최대가 중앙값 `15만 원` (`1만~38만 2,500원`).
- **골드크라운(`O0100`, 442곳):** 최소가 중앙값 `40만 원`, 최대가 중앙값 `50만 원` (`14만~106만 7,000원`).
- **비급여 고지·심평원 언급 `20 / 108편` (`19%`):** 나머지 88편은 의료법 제45조 비급여 사전 고지를 언급하지 않았습니다.

---

## 첫 화면에서 바로 하는 일 & 결과 다음 한 걸음

1. **진료 항목 선택 & 이중 SVG 가격 눈금자:** 위 붉은 점(AI 답변 원문 금액), 아래 먹색 막대(심평원 실제 병원 최소~최대 중앙값), 세로 청록 선(내 예산 슬라이더)을 한 눈금 위에서 비교합니다.
2. **심평원 실제 비급여 금액 조회 (`/api/hira`):** 항목명·병원명·지역으로 병원별 실제 최소~최대 금액, 병원 공식 비급여 고지 페이지 URL, 네이버 지도 열기, 후보 저장(`localStorage` 삭제·되돌리기)까지 이어집니다.
3. **예약 전화 전 물을 문장 복사 & 다음 주 재확인 캘린더(`.ics`):** 예산이 반영된 전화 질문 문장을 한 번에 복사하고, 다음 측정 주 재확인 `.ics` 일정을 기기 캘린더에 등록합니다.

---

## 쓴 GenRank.com API v2 및 외부 공공데이터 API

| 경로 / 스크립트 | 호출 API | 쓰임 |
| --- | --- | --- |
| `scripts/refresh-genrank.mjs` | `GET /categories/{key}/questions?language=ko`<br>`GET /questions/{slug}/results?language=ko` | 18개 질문 · 108편 원문 집계 (`src/data/genrank-measured.json`) |
| `GET /api/question/[slug]`, `/q/[slug]` | `GET /questions/{slug}/results?language=ko` | `ETag` + 6시간 TTL 캐시, 10초 타임아웃, 스냅샷 폴백 |
| `scripts/refresh-hira.mjs`, `GET /api/hira` | `GET apis.data.go.kr/B551182/nonPaymentDamtInfoService/getNonPaymentItemHospList` | 심평원 실제 병원 1,172곳 비급여 최소~최대 금액 및 병원 고지 URL 조회 |

---

## 검색 노출·디자인·안정성

- **검색 노출:** 홈(`/`), 질문별 18개(`/q/[slug]`), 비급여 항목별 3개(`/item/H1100`, `/item/L1100`, `/item/O0100`) 모두 서버 렌더링(SSR)하며 `generateMetadata`, 동적 `1200×630` `opengraph-image.tsx`, `/robots.txt`, `/sitemap.xml`을 제공합니다.
- **디자인 & 모바일 실측:** 진료비 영수증 메타포(종이 `#FAF9F6`, 먹색 `#141413` 17.6:1, 의료 청록 `#0F766E`, 인주 `#B42318`, 직접 그린 SVG 이중 눈금자). `360/390/430px` × 3경로 9칸 가로 넘침 `0px`, 버튼 최소 높이 `48px` 실측 결과는 [docs/phone-check.md](./docs/phone-check.md), 4화면 캡처는 [docs/screens.png](./docs/screens.png)에 있습니다.
- **보안 및 오류 처리 5종:** `GENRANKAPI_KEY`와 `HIRA_API_KEY`는 서버 환경변수에서만 읽습니다. 느린 응답(10초/12초 타임아웃), 한도 초과(`429`), API 오류(`5xx`), 빈 결과, `HIRA_API_KEY` 미설정 안내를 화면에 표시합니다.

---

## 실행 및 검증

```bash
npm install
cp .env.example .env
# .env에 GENRANKAPI_KEY, HIRA_API_KEY 입력

npm run dev          # 로컬 실행 (http://localhost:3000)
npm test             # Vitest 단위 테스트 (5개 통과)
npm run lint         # ESLint 검사
npm run build        # 프로덕션 빌드
npm run refresh      # GenRank.com API v2 새 측정 주 갱신
npm run refresh:hira # 심평원 비급여 1,172곳 벤치마크 갱신
```

---

## 쓴 도구 및 출처

- **Antigravity (Google DeepMind) — Gemini:** 기획 검토, 코드 작성, 단위 테스트, 모바일 실측·캡처 스크립트 작성
- **GenRank.com API v2:** 치과·임플란트·치아교정·피부과 질문 18개, 답변 108편 원문 데이터
- **공공데이터포털:** 건강보험심사평가원 비급여 진료비 정보조회서비스(1,172곳) · 법령: 의료법 제45조

**Source: GenRank.com**
