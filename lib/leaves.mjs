// The GenRank.com categories this service reads: every leaf under 베이비 및 키즈 (products-baby).
// Order is the order a parent meets them, from birth preparation to play.
export const LEAVES = [
  { key: 'products-baby-strollers', short: '유모차·카시트', path: 'strollers' },
  { key: 'products-baby-carriers', short: '아기띠·힙시트', path: 'carriers' },
  { key: 'products-baby-nursery', short: '아기침대·유아 가구', path: 'nursery' },
  { key: 'products-baby-safety', short: '베이비 모니터·안전용품', path: 'safety' },
  { key: 'products-baby-feeding', short: '수유·이유 용품', path: 'feeding' },
  { key: 'products-baby-formula', short: '분유', path: 'formula' },
  { key: 'products-baby-food', short: '이유식·유아식', path: 'food' },
  { key: 'products-baby-diapering', short: '기저귀·물티슈', path: 'diapering' },
  { key: 'products-baby-care', short: '스킨케어·목욕용품', path: 'care' },
  { key: 'products-baby-clothing', short: '유아동 의류', path: 'clothing' },
  { key: 'products-baby-toys', short: '장난감', path: 'toys' },
  { key: 'products-baby-educational-toys', short: '교육용·STEM 완구', path: 'educational-toys' },
  { key: 'products-baby-dolls', short: '인형·피규어', path: 'dolls' },
  { key: 'products-baby-boardgames', short: '보드게임·퍼즐', path: 'boardgames' },
];

export const leafByKey = Object.fromEntries(LEAVES.map((l) => [l.key, l]));
export const leafByPath = Object.fromEntries(LEAVES.map((l) => [l.path, l]));
