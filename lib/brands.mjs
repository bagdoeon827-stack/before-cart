// Brand keys checked one by one against the titles and firm names of the recall notices they match (week 2026-12-20).
// Only APPROVED keys put a recall on a brand. REJECTED keys belong to another company or are common words.
// A key in neither list that hits a record leaves the brand as "not checked yet" until someone reads the notice.
const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);

export const APPROVED = new Set(list(`
a2 platinum, antilop, baby brezza, baby jogger, babybjorn, babysense, babyzen, bandai, barbie, beaba, brio, britax, bugaboo,
burts bees, chicco, davinci, da vinci, delta children, delta enterprise, dr browns, educational insights, ergobaby, fisher price,
graco, green toys, haba, hanna andersson, hanna anderson, hape, hello kitty, hot wheels, ikea, inglesina, joolz, konges, kyte baby,
lamaze, leapfrog, learning resources, lego, lillebaby, lovevery, mattel, maxi cosi, melissa and, melissa and doug, mima, mockingbird, mompush, nuna,
pampers, philips, plan toys, plantoys, pokemon, safety 1st, sanrio, silver cross, sleepi, snap circuits, sniglar, spin master,
stokke, summer infant, tiny love, tommy hilfiger, uniqlo, uppababy, vtech, xplory`));

export const REJECTED = new Set(list(`
around, bebe, blue, bonita, burts, costco, crayon, daiso, delta, disney, doctor, easy, educational, embrace, fisher, funny,
furniture, genius, go fish, good, green, hanna, harmony, hello, honest, igloo, lady, learning, littles, magenta, magnetic, maxi,
melissa, micro, monica, monster, national, nova, omni, one piece, peanut, petit, plan, product, rainbow, ryan, safety, scratch,
silver, snails, snap, spin, spongebob, stitch, story, summer, tiny, tommy, under, under the, wearable, wonder`));

// Korean brand words read from GenRank.com's own name pairs (부가부 = Bugaboo). Only the words below, each checked
// one by one, may carry an APPROVED key to a product that is listed in Korean only. 누나, 요요 and 다빈치 are left out on purpose.
export const KO_CHECKED = new Set(list(`
군리크, 그라코, 그레이코, 뉴나, 닥터브라운, 닥터브라운스, 레고, 마테엘, 마텔, 매텔, 맥시코시, 멕시코시, 멜리사앤더그, 미마, 바비,
반다이, 밴다이, 베아바, 베이비브레짜, 부가부, 브라이택스, 브라이텍스, 브레짜, 브리오, 브리텍스, 브이테크, 브이텍, 산리오,
산리오캐릭터즈, 세이프티퍼스트, 스냅서킷, 스냅써킷, 스니글라르, 스토카, 스토케, 슬리피, 실버크로스, 아이케아, 에르고, 에르고베이비,
유니클로, 유니클로키즈, 이케아, 이케아닷컴, 잉글레시나, 줄즈, 치코, 타이니러브, 트로파스트, 팸퍼스, 페이셔프라이스, 포켓몬,
포켓몬스터, 폭스5, 플랜토이즈, 피셔프라이스, 하페, 헤이프`));

// Names whose Latin spelling is shared with a different product, and brands whose firm name differs from the brand.
export const BY_NAME = [
  { test: /다빈치 코드|davinci code/i, dropKeys: ['davinci', 'da vinci'] },
  { test: /^delta children/i, extraKeys: ['delta enterprise'] },
  { test: /^summer (3d|infant)/i, extraKeys: ['summer infant'] },
  { test: /melissa|멜리사/i, extraKeys: ['melissa and doug'] },
  { test: /^hanna andersson/i, extraKeys: ['hanna anderson'] },
];
export const rulesFor = (name) => BY_NAME.filter((r) => r.test.test(name || '')).reduce((a, r) => ({
  extraKeys: [...a.extraKeys, ...(r.extraKeys || [])], dropKeys: [...a.dropKeys, ...(r.dropKeys || [])] }), { extraKeys: [], dropKeys: [] });
