# 모바일 배치·디자인·SSR 실측 보고서 (`docs/phone-check.md`)

실측 스크립트: [scripts/phone-audit.mjs](../scripts/phone-audit.mjs), [scripts/capture-screens.mjs](../scripts/capture-screens.mjs)  
디자인 규칙: [src/app/globals.css](../src/app/globals.css) 맨 위 주석 및 CSS 변수

![모바일 390x844 실측 화면 4종 (홈 영수증·이중 눈금자, 심평원 330곳 실측 조회, 질문 상세, 임플란트 항목 상세)](./screens.png)

## 1. 진료비 영수증 디자인 규칙
- 종이색 `#FAF9F6`, 카드 `#FFFFFF`, 점선 구분선 `#D6D3CD`
- 먹색 글자 `#141413`(명암비 17.6:1), 보조 글자 `#57534E`(명암비 7.1:1)
- 의료 청록 `#0F766E`(예산·확인됨), 인주 경고 `#B42318`(금액 미기재·편차)
- 보라·파랑 그라데이션, 글래스모피즘, 이모지 아이콘 없음. 여백 `8 / 16 / 24px`, 주요 버튼 최소 높이 `48px`.

## 2. 모바일 3종 폭 × 3개 경로 실측 (9칸 전부 통과)

| 경로 | 화면 폭 | 가로 넘침 (`overflowPx`) | 제목 (`h1`) | 본문 (`body`) | 주요 버튼 최소 높이 |
| --- | --- | :---: | :---: | :---: | :---: |
| `/` | `360×800` | `0px` | `24px` | `16px` | `48px` |
| `/` | `390×844` | `0px` | `24px` | `16px` | `48px` |
| `/` | `430×932` | `0px` | `24px` | `16px` | `48px` |
| `/q/dental-network-brands-affordable` | `360×800` | `0px` | `24px` | `16px` | `48px` |
| `/q/dental-network-brands-affordable` | `390×844` | `0px` | `24px` | `16px` | `48px` |
| `/q/dental-network-brands-affordable` | `430×932` | `0px` | `24px` | `16px` | `48px` |
| `/item/H1100` | `360×800` | `0px` | `24px` | `16px` | `48px` |
| `/item/H1100` | `390×844` | `0px` | `24px` | `16px` | `48px` |
| `/item/H1100` | `430×932` | `0px` | `24px` | `16px` | `48px` |

## 3. 첫 HTML(SSR) 및 검색 노출 검증
- `/robots.txt`, `/sitemap.xml`, `/opengraph-image`, `/q/[slug]/opengraph-image`, `/item/[code]/opengraph-image`: 모두 `200 OK`
- `/` 첫 HTML: `200 OK`, 본문 `3,265자`, `og:image` 포함, `측정 주: 2026-12-20` 포함, `GenRank.com` 질문 링크 포함, `noindex` 없음
- `/q/dental-network-brands-affordable` 첫 HTML: `200 OK`, 본문 `2,455자`, `og:image`·`측정 주`·`GenRank.com` 링크 포함
- `/item/H1100` 첫 HTML: `200 OK`, 본문 `1,429자`, `og:image`·`GenRank.com` 링크 포함
