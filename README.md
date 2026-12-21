# 담기 전에

**AI가 추천한 아기용품, 장바구니에 담기 전에 공식 리콜 기록부터 봅니다.**

https://bagdoeon827-stack.github.io/before-cart/

출산을 앞두고 AI에게 “신생아 유모차 뭐 사?”라고 물어 추천을 받은 부모가, 결제 버튼을 누르기 전날 밤 휴대폰으로 여는 서비스입니다. ChatGPT, Gemini, 네이버 AI 같은 AI 6곳이 이번 주 아기용품 질문에 답하며 부른 브랜드와 제품을 미국·캐나다 정부의 공식 리콜 기록과 한 줄씩 맞춰 보고, 사려는 모델이 리콜 대상인지 확인한 뒤 목록에 담습니다.

출처: GenRank.com

## 무엇을 하나

- **AI 답에 빨간 펜**: GenRank.com이 매주 AI 6곳에 묻는 아기용품 질문의 실제 답에서 브랜드가 나온 문장을 보여 주고, 그 옆에 리콜 기록을 적습니다.
- **이번 주에만 알 수 있는 숫자**: AI가 부른 브랜드 가운데 공식 리콜 기록이 있는 곳, 그리고 그 브랜드를 부르며 리콜을 말한 답이 몇 개인지 셉니다.
- **모델 확인**: 상자에 적힌 모델명을 넣으면 저장된 기록과 미국 CPSC의 최신 기록을 함께 찾아, 리콜 대상인지 바로 알려 줍니다.
- **내 목록**: 담아 둔 제품은 일요일 측정마다 다시 맞춰 보고, 새 리콜이 생기면 맨 위에 표시합니다. 목록을 주소 하나로 배우자에게 보내고, 다음 측정 뒤 다시 확인하라는 캘린더 알림(.ics)을 받을 수 있습니다.

## 쓰는 GenRank.com API

| 경로 | 쓰는 곳 |
|---|---|
| `GET /runs?language=ko` | 최신 completed 주를 찾고, 새 주가 나올 때만 다시 읽기 |
| `GET /models?language=ko` | AI 6곳의 이름 |
| `GET /categories/{key}?language=ko` | 분야 이름 |
| `GET /categories/{key}/rankings?language=ko&week=` | 분야별 순위와 지난주 순위 |
| `GET /categories/{key}/questions?language=ko` | 분야의 질문 목록 |
| `GET /questions/results?slugs=…&language=ko` | 질문마다 AI 6곳의 답, 답에 나온 브랜드와 순서 |
| `GET /entities/{id}?language=ko` | 브랜드의 영문 이름, 별칭, 웹사이트 (리콜 기록과 맞출 때) |

읽는 분야는 `products-baby` 아래 14곳입니다(`lib/leaves.mjs`). 화면의 모든 데이터 옆에 그 데이터가 나온 GenRank.com 페이지(`/ko-kr/c/…`, `/ko-kr/e/…`, `/ko-kr/q/…`)와 측정 주를 적습니다.

## 리콜 기록

| 기관 | 내려받는 곳 |
|---|---|
| 미국 소비자제품안전위원회(CPSC) | `https://www.saferproducts.gov/RestWebServices/Recall?format=json` |
| 캐나다 보건부(Health Canada) | `recalls-rappels.canada.ca` 공개 데이터 |
| 미국 식품의약국(FDA) | `api.fda.gov/food/enforcement.json` (분유·이유식) |

브랜드는 GenRank.com의 영문 이름·별칭·웹사이트 주소로 찾고, 리콜한 회사·수입사·유통사 이름이 그 브랜드로 시작할 때만 연결합니다(`lib/match.mjs`). 어린이 제품 기록만 씁니다. 모델명이 리콜 제품 이름에 모두 들어 있으면 따로 표시합니다.

## 구조

```
.github/workflows/data.yml   6시간마다: GenRank.com 새 주가 있으면 읽기, 리콜 기록은 하루 한 번
.github/workflows/site.yml   테스트 → 빌드 → GitHub Pages
lib/genrank.mjs              API 클라이언트: ETag 저장, 분당 한도 아래로 속도 조절, 429/503 대기, 한도 초과 시 저장본
scripts/fetch-genrank.mjs    최신 주의 순위·질문·답·브랜드를 data/genrank/snapshot.json으로
scripts/fetch-recalls.mjs    리콜 기록을 data/recalls/로
lib/match.mjs                브랜드와 리콜 기록 연결
lib/model.mjs                페이지에 보일 숫자 계산
lib/render.mjs, scripts/build.mjs  정적 페이지, 공유 그림(og:image), sitemap.xml
site/                        스타일과 브라우저 스크립트
```

받은 응답은 `data` 브랜치에 저장하고, `/runs`가 새 주를 completed로 알릴 때만 다시 읽습니다. API 키는 GitHub Actions 비밀값 `GENRANK_API_KEY`에만 있고, 저장소와 화면에는 없습니다. 브라우저는 GenRank.com API를 부르지 않습니다.

모든 페이지는 정적 HTML이라 검색엔진과 AI 검색이 첫 HTML에서 내용을 읽습니다. 분야(`/c/…`), 브랜드(`/b/…`), 질문(`/q/…`)마다 따로 열리는 주소와 제목, 설명, 공유 그림이 있습니다.

## 실행

Node.js 22 이상.

```sh
npm ci
npm test
export GENRANK_API_KEY=grk_...        # https://www.genrank.com/api-key
DATA_DIR=data node scripts/fetch-genrank.mjs
DATA_DIR=data node scripts/fetch-recalls.mjs
SITE_URL=http://localhost:8080/ node scripts/build.mjs
npx serve dist -l 8080
```

`NO_OG=1`이면 공유 그림을 건너뜁니다. 화면은 빈 결과, 느린 응답, 연결 실패(CPSC 실시간 검색 포함)를 각각 문구로 알려 줍니다.

## 한계

- 해외 기록입니다. 국내 판매 모델은 [제품안전정보센터](https://www.safetykorea.kr/recall/recallBoard)에서 함께 확인해야 합니다.
- 한글 이름만 있는 국내 브랜드는 해외 기록과 맞추지 못합니다. 이때는 “맞추지 못함”으로 표시하고, 안전하다고 말하지 않습니다.
- AI가 추천한 순위는 GenRank.com이 AI 답에서 센 것이며 품질이나 판매 순위가 아닙니다.
- 이 서비스는 안전 인증이 아닙니다.

## 만든 사람과 도구

박부건. 코드, 테스트, 디자인, 문구는 AI 코딩 에이전트로 만들었습니다. 글꼴은 Pretendard, 나눔명조, 나눔손글씨 펜(모두 SIL Open Font License 1.1)을 사이트에서 직접 제공합니다. 리콜 기록은 각 기관의 공개 데이터입니다.

GenRank.com 개발·영상 공모전 2027 개발 트랙 참가작입니다.

## 라이선스

코드: MIT. 데이터: GenRank.com 데이터는 GenRank.com 이용약관 3조를 따르며 출처를 “GenRank.com”으로 적습니다.
