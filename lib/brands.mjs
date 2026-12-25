// Brand keys checked by hand against the recall notices they match (week 2026-12-20).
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
