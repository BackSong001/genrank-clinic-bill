# 비급여 눈금 — GenRank.com 공모전 제출 문구 (2,000자 이내 일반 텍스트)

```text
비급여 눈금 - AI가 저렴하다고 한 치과, 들은 견적을 심평원 눈금에 찍기

배포 주소: https://genrank-clinic-bill.vercel.app
GitHub: https://github.com/BackSong001/genrank-clinic-bill

- 누가 언제
치과, 임플란트, 치아교정, 피부과 예약 전화를 걸기 직전. AI 추천 답변에 실제 비급여 금액이 빠져 있어 얼마가 나올지 모를 때 여는 도구입니다.

- 첫 화면에서 바로 하는 일과 재방문 이유
설명이나 표보다 도구를 최상단에 놓아 360x800 작은 휴대폰에서도 스크롤 없이 제목(38px), 항목 선택, 견적 입력(375px), 심평원 330곳 백분위 영수증 도장(439px), 이중 SVG 눈금자(636px), 전화 질문 복사 버튼(795px)까지 한 화면에 들어옵니다(docs/phone-check.md, docs/screens.png).
들은 견적(예: 99만 원, 250만 원)을 넣으면 심평원 실제 병원 1,172곳 정렬 분포에서 상위/하위 몇 %인지 영수증 도장으로 판정해 공유할 수 있습니다.
심평원 조회에서 병원을 견적장에 담아 두었다가 전화나 상담 뒤 다시 열어 실제 견적을 적으면 해당 병원의 심평원 공개 범위와 바로 대조하고, 다음 주 새 측정 주 알림(.ics)과 갱신 배지를 띄웁니다.

- 데이터에서 찾아낸 사실 (2026-12-20, GenRank 108편 x 심평원 1,172곳)
1. 금액(원)을 빠뜨린 AI 답변 100/108편(93%) - 금액을 적은 답은 8편뿐입니다.
2. 저렴, 가성비 언급 20편 중 16편(80%)이 금액 미기재.
3. 심평원 임플란트(H1100, 330곳) 최소가 중앙값 140만 원, 최대가 중앙값 2,025,000원(50만~4,159,690원, 8.3배 편차). 반면 dental-network-brands-affordable에서 AI가 적은 금액(16만~130만 원)은 실제 최소가 중앙값보다 전부 낮습니다.
4. 복합레진(L1100, 400곳) 7만~15만 원, 골드크라운(O0100, 442곳) 40만~50만 원. 비급여 고지 언급 20/108편(의료법 제45조).

- API, 주간 자동 갱신, 검색 노출, 안정성
GET /api/v2/runs?language=ko(fetchLatestRunWeek)로 새 week_start를 6시간마다 ETag 확인하고, 새 주가 감지되면 /questions/{slug}/results 캐시를 자동 무효화해 갱신합니다. 심평원 getNonPaymentItemHospList도 서버(/api/hira)에서만 호출합니다(키 비노출).
홈(/), 질문 18개(/q/[slug]), 항목 3개(/item/H1100, L1100, O0100) 모두 SSR, 측정 주와 GenRank 원문 링크, 동적 1200x630 og:image, robots.txt, sitemap.xml 제공.
진료비 영수증 디자인(#FAF9F6, #141413 17.6:1, 48px 버튼, 9칸 가로 넘침 0px). 타임아웃, 429, 오류, 빈 결과, 키 미설정 5종 화면 안내.
실행 - npm install, .env 설정, npm run dev, npm test(6/6 통과), npm run build.
쓴 도구 - Antigravity(Google DeepMind, Gemini), GenRank.com API v2, 공공데이터포털 심평원 비급여 진료비 API.

Source: GenRank.com
```
