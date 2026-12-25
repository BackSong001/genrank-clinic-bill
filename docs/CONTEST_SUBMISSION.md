# 비급여 눈금 — GenRank.com 공모전 제출 문구 (2,000자 이내 일반 텍스트)

```text
비급여 눈금 - AI가 저렴하다고 한 치과, 병원 실제 비급여 가격 대조

배포 주소: https://genrank-clinic-bill.vercel.app
GitHub: https://github.com/BackSong001/genrank-clinic-bill

- 누가 언제
치과, 임플란트, 치아교정, 피부과 예약 전화를 걸기 직전. AI가 추천한 병원 답변에 실제 비급여 금액이 빠져 있어 얼마가 나올지 모를 때 여는 도구입니다.

- 데이터에서 찾아낸 사실 (2026-12-20, GenRank 답변 108편 x 심평원 병원 1,172곳)
GenRank.com API v2 치과, 임플란트, 교정, 피부과 질문 18개, 답변 108편을 건강보험심사평가원 비급여 진료비 API 실제 병원 1,172곳과 대조했습니다.
1. 금액(원)을 빠뜨린 답변 100/108편(93%) - 구체적 금액을 적은 답은 8편뿐입니다.
2. 저렴, 가성비, 합리적 언급 20편 중 16편(80%)이 금액 미기재 - 싸다고 하면서 얼마인지 안 적었습니다.
3. 심평원 치과임플란트(H1100) 실제 병원 330곳 최소가 중앙값 140만 원, 최대가 중앙값 2,025,000원(50만~4,159,690원, 8.3배 편차). 반면 dental-network-brands-affordable에서 AI가 저렴하다며 적은 금액(16만~130만 원)은 실제 병원 최소가 중앙값보다 전부 낮습니다.
4. 복합레진(L1100, 400곳) 중앙값 7만~15만 원, 골드크라운(O0100, 442곳) 중앙값 40만~50만 원.
5. 비급여 고지, 심평원 언급은 20/108편(19%)뿐입니다(의료법 제45조).

- 첫 화면과 결과 다음 한 걸음
진료 항목을 고르면 직접 그린 이중 SVG 가격 눈금자에 AI 금액(붉은 점), 심평원 중앙값(먹색 막대), 내 예산(청록 선)이 함께 놓입니다.
항목명, 병원명, 지역으로 심평원 실제 비급여 금액을 조회하고 병원 고지 페이지와 네이버 지도 열기, 후보 저장(삭제 되돌리기), 예약 전화 전 물을 문장 복사, 다음 주 재확인 캘린더(.ics) 등록으로 이어집니다.

- API, 검색 노출, 디자인과 안정성
GenRank API v2(/categories/{key}/questions, /questions/{slug}/results, ETag 6시간 캐시)와 심평원 getNonPaymentItemHospList를 서버에서만 호출합니다(GENRANKAPI_KEY, HIRA_API_KEY 비노출).
홈(/), 질문 18개(/q/[slug]), 비급여 항목 3개(/item/H1100, L1100, O0100) 모두 SSR, 측정 주와 GenRank.com 원문 링크, 동적 1200x630 og:image, robots.txt, sitemap.xml 제공.
진료비 영수증 콘셉트(#FAF9F6, #141413 17.6:1, #0F766E, #B42318), 360/390/430px 9칸 가로 넘침 0px, 버튼 48px 실측(docs/phone-check.md, docs/screens.png). 타임아웃, 429, 오류, 빈 결과, 키 미설정 5종 화면 안내.
실행 - npm install, .env 설정, npm run dev, npm test(5/5 통과), npm run build.
쓴 도구 - Antigravity(Google DeepMind, Gemini), GenRank.com API v2, 공공데이터포털 심평원 비급여 진료비 API.

Source: GenRank.com
```
