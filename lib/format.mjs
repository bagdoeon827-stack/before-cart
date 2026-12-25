export const dot = (d) => (d ? String(d).slice(0, 10).replaceAll('-', '.') : '');
export const dotKst = (iso) => (iso ? dot(new Date(Date.parse(iso) + 9 * 3600e3).toISOString()) : '');
export const monthDot = (d) => (d ? String(d).slice(0, 7).replaceAll('-', '.') : '');
export const n = (x) => Number(x || 0).toLocaleString('ko-KR');
export const SOURCE = {
  cpsc: { short: '미국 CPSC', name: '미국 소비자제품안전위원회(CPSC)' },
  healthcanada: { short: '캐나다 보건부', name: '캐나다 보건부(Health Canada)' },
  fda: { short: '미국 FDA', name: '미국 식품의약국(FDA)' },
};
// Sunday that starts the next GenRank.com week after the given week_start.
export function nextWeek(weekStart) {
  const d = new Date(`${weekStart}T00:00:00+09:00`);
  d.setUTCDate(d.getUTCDate() + 7);
  return new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
}
export const pathOf = {
  entity: (slug) => `b/${encodeURIComponent(slug)}/`,
  leaf: (path) => `c/${path}/`,
  question: (slug) => `q/${encodeURIComponent(slug)}/`,
};
