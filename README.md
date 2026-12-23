# 비급여 눈금 (GenRank Clinic Bill)

**누가 언제:** 치과·임플란트·치아교정·피부과 예약 전화를 걸기 직전, AI가 추천한 병원 답변에 실제 비급여 금액이 빠져 있어 얼마가 나올지 모르는 사람.

- **저장소:** https://github.com/BackSong001/genrank-clinic-bill
- **출처:** Source: GenRank.com

---

## 데이터에서 찾아낸 것 (`2026-12-20`, 4개 분야 질문 18개 · AI 답변 108편)

GenRank.com API v2에서 치과(`services-health-dental`), 임플란트(`services-health-implant`), 치아교정(`services-health-orthodontics`), 피부과(`services-health-dermatology`)의 실제 응답 108편을 받아 규칙으로 집계했습니다(`src/data/genrank-measured.json`).

- **금액(`원`)을 빠뜨린 답변 `100 / 108편` (`93%`):** 구체적인 금액을 적은 답변은 단 **8편**뿐입니다.
- **&ldquo;저렴·가성비·합리적&rdquo;이라고 적은 답변 `20편` 중 `16편` (`80%`)은 금액 미기재:** 저렴하다고 말하면서도 정작 얼마인지는 적지 않았습니다.
- **비급여 고지·심평원 언급 `20 / 108편` (`19%`):** 나머지 88편은 의료법 제45조 비급여 사전 고지나 심평원 공개 가격을 언급하지 않았습니다.
- **같은 질문 안에서도 최대 8배 차이:** `dental-network-brands-affordable` 질문에서 AI가 적은 금액은 **16만 원 ~ 130만 원**까지 벌어졌습니다.

함께 쓴 바깥 자료:
- **건강보험심사평가원 비급여 진료비 정보조회서비스 API** (`apis.data.go.kr/B551182/nonPaymentDamtInfoService/getNonPaymentItemHospDtlList`)
- **의료법 제45조(비급여 진료비용 등의 고지)**

---

## 첫 화면에서 바로 하는 일 & 결과 다음 한 걸음

1. **진료 항목(치과·임플란트·치아교정·피부과) 선택 & 예산 눈금자(SVG):** 붉은 점은 GenRank.com 답변 원문에 적힌 실제 금액, 청록 선은 내 예산입니다.
2. **건강보험심사평가원 실제 비급여 금액 조회:** 항목명·병원명·지역으로 서버 프록시(`/api/hira`)를 통해 실제 병원별 최소~최대 비급여 금액을 조회합니다.
3. **다음 행동:**
   - **예약 전화 전 물을 문장 복사** (`buildPhoneCheckScript`)
   - **심평원 비급여 포털 열기** (`hira.or.kr/npay`)
   - **비교 후보 저장 / 삭제 되돌리기** (`localStorage`) + 네이버 지도 열기
   - **다음 주 새 측정 주 재확인 캘린더(`.ics`) 다운로드** (`buildWeeklyRecheckIcs`)

---

## 쓴 GenRank.com API v2 및 외부 API

| 내부 경로 | 호출 API | 쓰임 |
| --- | --- | --- |
| `scripts/refresh-genrank.mjs` | `GET /categories/{key}/questions?language=ko`<br>`GET /questions/{slug}/results?language=ko` | 18개 질문 · 108편 원문 집계 및 `src/data/genrank-measured.json` 갱신 |
| `GET /api/question/[slug]` & `/q/[slug]` | `GET /questions/{slug}/results?language=ko` | `ETag` + 6시간 TTL 캐시, 10초 타임아웃, 스냅샷 폴백 |
| `GET /api/hira` | `GET apis.data.go.kr/B551182/nonPaymentDamtInfoService/getNonPaymentItemHospDtlList` | 병원별 실제 비급여 최소~최대 금액 조회 |

---

## 검색 노출·디자인·안정성

- **검색 노출:** 홈(`/`)과 질문별 상세(`/q/[slug]`) 모두 서버 렌더링으로 첫 HTML에 본문, `측정 주: 2026-12-20`, 모든 질문의 `https://www.genrank.com/ko-kr/q/{slug}` 링크를 포함합니다. `/robots.txt`, `/sitemap.xml`, 동적 `1200×630` `/opengraph-image`, `/q/[slug]/opengraph-image`를 제공합니다.
- **디자인(진료비 영수증 메타포):** 종이색 `#FAF9F6`, 먹색 `#141413`(명암비 17.6:1), 의료 청록 `#0F766E`, 경고 인주 `#B42318`, 직접 그린 SVG 가격 눈금자. 보라·파랑 그라데이션, 이모지, 글래스모피즘을 쓰지 않았습니다. 여백 `8 / 16 / 24px`, 버튼 최소 높이 `48px`.
- **보안 및 오류 처리 4종:** `GENRANKAPI_KEY`와 `HIRA_API_KEY`는 서버 환경변수에서만 읽습니다. 느린 응답(10초/12초 타임아웃), 한도 초과(`429`), API 오류(`5xx`), 빈 결과, `HIRA_API_KEY` 미설정 안내를 모두 화면에 표시합니다.

---

## 실행 및 검증

```bash
npm install
cp .env.example .env
# .env에 GENRANKAPI_KEY와 HIRA_API_KEY 입력

npm run dev      # 로컬 실행 (http://localhost:3000)
npm test         # Vitest 단위 테스트 (가격 추출·실측 집계·.ics 검증)
npm run lint     # ESLint 검사
npm run build    # 프로덕션 빌드
npm run refresh  # GenRank.com API v2 새 측정 주 데이터 갱신
```

---

## 쓴 도구 및 출처

- **Antigravity (Google DeepMind) — Gemini:** 기획 검토, 코드 작성, 단위 테스트 및 검증 스크립트 작성
- **GenRank.com API v2:** 치과·임플란트·치아교정·피부과 질문 18개, 답변 108편 원문 데이터
- **공공데이터포털:** 건강보험심사평가원 비급여 진료비 정보조회서비스

**Source: GenRank.com**
