# 담기 전에

**AI가 추천한 아기용품, 장바구니에 담기 전에 공식 리콜 기록부터 봅니다.**

https://bagdoeon827-stack.github.io/before-cart/

출산을 앞두고 AI에게 “신생아 유모차 뭐 사?”라고 물어 추천을 받은 부모가, 결제 버튼을 누르기 전날 밤 휴대폰으로 여는 서비스입니다. ChatGPT, Gemini, 네이버 AI 같은 AI 6곳이 이번 주 아기용품 질문에 답하며 부른 브랜드와 제품을 미국·캐나다 정부의 공식 리콜 기록과 한 줄씩 맞춰 보고, 사려는 모델이 리콜 대상인지 확인한 뒤 목록에 담습니다.

출처: GenRank.com

## 무엇을 하나

- **AI 답에 빨간 펜**: GenRank.com이 매주 AI 6곳에 묻는 아기용품 질문의 실제 답에서 브랜드가 나온 문장을 보여 주고, 그 옆에 리콜 기록을 적습니다.
- **이번 주에만 알 수 있는 숫자**: AI가 부른 브랜드 가운데 공식 리콜 기록이 있는 곳, 그리고 그 브랜드가 나온 답 가운데 리콜이라는 말이 나온 답이 몇 개인지 셉니다.
- **AI 6곳 비교**: 같은 질문을 같은 주에 받은 AI 6곳이, 공식 리콜 기록이 있는 브랜드를 답 몇 개에서 불렀는지 나란히 셉니다. 2026.12.27 주에는 답 612개 중 223개에 그런 브랜드가 나왔습니다. 가장 많은 곳은 102개 중 46개(세 곳이 같음), 가장 적은 곳은 22개였고, 리콜이라는 말이 나온 답은 6곳을 합쳐 2개였습니다. 답 하나는 브랜드가 여럿 나와도 한 번만 셉니다.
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

브랜드와 리콜 기록은 세 단계로 잇습니다.

1. **후보 찾기** (`lib/match.mjs`): GenRank.com의 영문 이름·별칭·웹사이트 주소에서 브랜드 이름을 뽑고, 리콜한 회사·수입사·유통사 이름이 그 이름으로 시작하는 어린이 제품 리콜 공지를 후보로 잡습니다.
2. **확인한 이름만 연결** (`lib/brands.mjs`): 후보 공지의 제목과 회사 이름을 하나씩 보고 같은 브랜드가 맞다고 확인한 이름(`APPROVED`)만 화면에 연결합니다. 흔한 단어만 겹치는 다른 회사(`REJECTED`, 예: 리안의 별칭 Ryan과 미국 회사 Ryan and Rose)는 연결하지 않습니다. 둘 다 아닌 이름이 공지와 겹치면 “확인 전”으로 두고 안전하다고 말하지 않습니다.
3. **한글 이름** (`lib/model.mjs`): 한글 이름만 있는 제품(부가부 폭스5 리뉴)은 GenRank.com에 함께 올라 있는 한글·영문 이름 짝(부가부 = Bugaboo)으로 브랜드를 찾습니다. 리콜 기록이 있는 브랜드는 그 한글 이름도 확인한 것(`KO_CHECKED`)만 쓰고, ‘호환’ 제품은 그 브랜드로 보지 않습니다.

모델명(브랜드를 뺀 나머지 단어)이 리콜 제품 이름에 모두 들어 있으면 “이 모델 이름이 들어간 리콜”로 따로 표시합니다.

## 구조

```
.github/workflows/data.yml   6시간마다: GenRank.com 새 주가 있으면 읽기, 리콜 기록은 하루 한 번
.github/workflows/site.yml   테스트 → 빌드 → GitHub Pages
lib/genrank.mjs              API 클라이언트: ETag 저장, 분당 한도 아래로 속도 조절, 429/503 대기, 한도 초과 시 저장본
scripts/fetch-genrank.mjs    최신 주의 순위·질문·답·브랜드를 data/genrank/snapshot.json으로
scripts/fetch-recalls.mjs    리콜 기록을 data/recalls/로
lib/match.mjs                브랜드 이름 뽑기, 리콜 공지 후보 찾기
lib/brands.mjs               확인을 마친 브랜드 이름, 이름만 겹치는 회사, 확인한 한글 브랜드 이름
lib/model.mjs                페이지에 보일 숫자 계산
lib/render.mjs, scripts/build.mjs  정적 페이지, 공유 그림(og:image), sitemap.xml
site/                        스타일과 브라우저 스크립트
```

받은 응답은 `data` 브랜치에 저장하고, `/runs`가 새 주를 completed로 알릴 때만 순위와 답을 다시 읽습니다. 브랜드 상세(`/entities/{id}`)는 한 번에 180건까지만 읽고 나머지는 다음 실행이 이어 읽어, 하루 한도 안에서 한 주를 한 번만 읽습니다. 아직 상세를 읽지 못한 이름은 “확인 전”으로 보입니다. API 키는 GitHub Actions 비밀값 `GENRANK_API_KEY`에만 있고, 저장소와 화면에는 없습니다. 브라우저는 GenRank.com API를 부르지 않습니다.

모든 페이지는 정적 HTML이라 검색엔진과 AI 검색이 첫 HTML에서 내용을 읽습니다. 분야(`/c/…`), 브랜드(`/b/…`), 질문(`/q/…`)마다 따로 열리는 주소와 제목, 설명, 공유 그림이 있습니다.

## 실행

Node.js 22 이상.

```sh
npm ci
npm test                              # API 클라이언트, 이름 맞추기, 숫자 계산, 인용문, 화면 테스트
export GENRANK_API_KEY=grk_...        # https://www.genrank.com/api-key
DATA_DIR=data node scripts/fetch-genrank.mjs
DATA_DIR=data node scripts/fetch-recalls.mjs
SITE_URL=http://localhost:8080/ node scripts/build.mjs
npx serve dist -l 8080
```

`NO_OG=1`이면 공유 그림을 건너뜁니다. 화면은 빈 결과, 느린 응답, 연결 실패(CPSC 실시간 검색 포함)를 각각 문구로 알려 줍니다.

## 휴대폰 화면

결제 전날 밤에 한 손으로 보는 화면이라 휴대폰을 기준으로 잡았습니다. 규칙은 `site/site.css`의 `@media (max-width: 420px)` 한 곳에 모여 있습니다.

| 정한 것 | 값 | 이유 |
|---|---|---|
| 본문 글자 | 16px 유지 (줄이지 않음) | iOS가 16px 미만 입력칸에서 자동 확대를 합니다 |
| 제목 | 28px / 줄높이 1.25 | 네 줄짜리 제목이 화면 절반을 먹지 않도록 |
| 단 구성 | 한 단 | 넓은 화면에서 답 옆에 있던 빨간 펜 메모가, 좁은 화면에서는 답 바로 아래로 내려갑니다 (`.line`) |
| 좌우 여백 | 20px | 엄지로 가려지는 가장자리를 피합니다 |
| 누르는 곳 | 최소 44px (작은 버튼 36px) | 손가락으로 눌러야 합니다 |
| 아래 띄움 | `env(safe-area-inset-bottom)` | 알림 문구가 홈 인디케이터에 가리지 않도록 (`.toast`) |
| 분야 바로가기 | 가로 스크롤, 스크롤바 숨김 | 줄바꿈으로 화면을 먹지 않도록 (`.jump`) |

인쇄용 규칙(`@media print`)도 따로 있습니다. 매장에서 종이로 확인할 수 있게 조작 버튼을 지웁니다.

실제 화면입니다. 모두 iPhone 폭(390×844, 2배 해상도)에서 찍었습니다.

| 첫 화면 | 브랜드 화면 | AI 6곳 비교 | 다시 올 이유 |
|---|---|---|---|
| <img src="docs/screens/phone-home.png" width="200" alt="휴대폰 첫 화면"> | <img src="docs/screens/phone-brand.png" width="200" alt="휴대폰 브랜드 화면"> | <img src="docs/screens/phone-models.png" width="200" alt="AI 6곳 비교 막대"> | <img src="docs/screens/phone-recheck.png" width="200" alt="다음 측정 알림"> |
| 제목 28px, 본문 16px, 좌우 20px | 빨간 펜 메모가 답 아래로 내려옴 | 막대가 한 줄을 다 씀 | 버튼 높이 44px |

## 화면이 비거나 느리거나 실패할 때

데이터를 기다리는 모든 단계는 네 가지 중 하나를 화면에 띄웁니다. 빈 화면으로 끝나지 않습니다. 구현은 `site/app.js`의 `state` 객체 한 곳이고, 모양은 `site/site.css`의 `.st` 규칙입니다.

| 상태 | 언제 | 화면 |
|---|---|---|
| `state.waiting` | 요청을 보냄 | “…을(를) 찾는 중…” (점 세 개가 움직임) |
| `state.slow` | 4초가 지남 | “미국 CPSC가 늦게 답하고 있습니다” — 느린 쪽이 페이지가 아니라 출처임을 밝힙니다 |
| `state.empty` | 성공했는데 결과가 0건 | “이번 주 AI 답에 나온 이름 중에는 없습니다. 다른 표기로 찾아보세요” |
| `state.fail` | 요청이 실패함 | 이유를 적고 **다시 시도** 버튼을 함께 띄웁니다 |

실제 화면입니다. 검색창에서 세 상태를 그대로 찍었습니다.

| 기다리는 중 | 결과가 없을 때 | 불러오지 못했을 때 |
|---|---|---|
| <img src="docs/screens/state-waiting.png" width="260" alt="기다리는 중 화면"> | <img src="docs/screens/state-empty.png" width="260" alt="빈 결과 화면"> | <img src="docs/screens/state-fail.png" width="260" alt="실패 화면과 다시 시도 버튼"> |
| “브랜드 목록을(를) 찾는 중…” | “이번 주 AI 답에 나온 이름 중에는 없습니다” | 빨간 글씨와 **다시 시도** 버튼 |

쓰는 곳은 세 군데입니다.

- **검색창(첫 화면):** `data/index.json`을 못 받으면 실패 문구와 다시 시도 버튼이 나옵니다. 다시 시도하면 캐시를 비우고 새로 받습니다.
- **모델 확인(브랜드 페이지):** 저장된 기록으로 먼저 답하고, 미국 CPSC 실시간 검색은 4초에 “늦다”, 12초에 중단합니다. 중단하거나 실패해도 저장된 기록으로 답을 끝냅니다.
- **내 목록:** 이번 주 기록을 못 받으면 저장해 둔 내용만 보여 주면서, 새 리콜을 확인하지 못했다는 사실과 다시 시도 버튼을 같이 띄웁니다.

## 한계

- 해외 기록입니다. 국내 판매 모델은 [제품안전정보센터](https://www.safetykorea.kr/recall/recallBoard)에서 함께 확인해야 합니다.
- 영문 브랜드 이름을 찾지 못한 국내 브랜드는 해외 기록과 맞추지 못합니다. 이때는 “맞추지 못함”으로 표시하고, 안전하다고 말하지 않습니다.
- 확인한 브랜드 이름은 2026.12.20 주 측정을 기준으로 만들었습니다. 새로 등장한 이름이 공지와 겹치면 확인하기 전까지 “확인 전”으로 남습니다.
- AI가 추천한 순위는 GenRank.com이 AI 답에서 센 것이며 품질이나 판매 순위가 아닙니다.
- 이 서비스는 안전 인증이 아닙니다.

## 만든 사람과 도구

박부건. 코드, 테스트, 디자인, 문구는 AI 코딩 에이전트로 만들었습니다. 글꼴은 Pretendard, 나눔명조, 나눔손글씨 펜(모두 SIL Open Font License 1.1)을 사이트에서 직접 제공합니다. 리콜 기록은 각 기관의 공개 데이터입니다.

GenRank.com 개발·영상 공모전 2027 개발 트랙 참가작입니다.

## 라이선스

코드: MIT. 데이터: GenRank.com 데이터는 GenRank.com 이용약관 3조를 따르며 출처를 “GenRank.com”으로 적습니다.
