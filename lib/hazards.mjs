// Korean labels for the hazard a recall names, read from the official English text.
const RULES = [
  ['질식', /chok|suffocat|asphyx|airway/],
  ['끼임·조임', /strangul|entrap|entangle/],
  ['넘어짐', /tip[- ]?over|tipping/],
  ['떨어짐', /\bfall|falls\b|falling/],
  ['손가락 끼임', /finger|amputat|pinch/],
  ['화재·화상', /fire|burn|overheat|thermal/],
  ['감전', /shock|electrocut/],
  ['베임', /lacerat|\bcut\b|sharp/],
  ['삼킴', /ingest|swallow|button batter|magnet/],
  ['유해물질', /\blead\b|phthalat|cadmium|chemical|toxic|benzene|methanol/],
  ['세균·곰팡이', /bacteria|salmonella|cronobacter|listeria|\bmold\b|\bmould\b|microb|contaminat/],
  ['알레르기 성분 미표시', /undeclared|allergen/],
  ['익수', /drown/],
  ['부상', /injur|impact|struck/],
];

export function hazardTags(r) {
  const text = [r.title, ...(r.hazards || []), r.description].join(' ').toLowerCase();
  const tags = RULES.filter(([, re]) => re.test(text)).map(([k]) => k);
  return tags.length ? tags.slice(0, 3) : ['기타 위험'];
}
