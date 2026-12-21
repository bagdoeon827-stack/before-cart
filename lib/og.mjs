// 1200×630 share pictures, drawn as SVG and rendered to PNG with resvg.
import { Resvg } from '@resvg/resvg-js';
import { esc } from './html.mjs';

const width = (s) => [...s].reduce((w, c) => w + (/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af\u4e00-\u9fff]/.test(c) ? 1 : /[A-Z0-9]/.test(c) ? 0.62 : c === ' ' ? 0.3 : 0.52), 0);

export function wrap(text, maxEm, maxLines = 3) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (width(next) <= maxEm || !cur) cur = next; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = `${lines[maxLines - 1].replace(/.{1}$/, '')}…`; }
  return lines;
}

export function ogSvg({ kicker, title, pen, penColor = '#c9342a', foot }) {
  const t = wrap(title, 14.5, 2);
  const size = t.length > 1 ? 68 : 80;
  const y0 = 292;
  const titleSvg = t.map((l, i) => `<text x="80" y="${y0 + i * (size * 1.16)}" font-family="Pretendard" font-weight="800" font-size="${size}" fill="#202322" letter-spacing="-2">${esc(l)}</text>`).join('');
  const penY = Math.min(y0 + (t.length - 1) * size * 1.16 + 100, 520);
  const rules = Array.from({ length: 9 }, (_, i) => `<line x1="0" x2="1200" y1="${90 + i * 60}" y2="${90 + i * 60}" stroke="#eef0ec" stroke-width="2"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="#ffffff"/>${rules}
<text x="80" y="118" font-family="Pretendard" font-weight="800" font-size="40" fill="#202322" letter-spacing="-1">담기 전에</text>
<path d="M258 98c4 3 8 7 11 11 5-11 14-19 25-26" fill="none" stroke="#c9342a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
<text x="80" y="186" font-family="Pretendard" font-weight="400" font-size="30" fill="#5e6461">${esc(kicker)}</text>
${titleSvg}
${pen ? `<text x="80" y="${penY}" font-family="Nanum Pen" font-size="78" fill="${penColor}">${esc(pen)}</text>` : ''}
<line x1="80" x2="1120" y1="548" y2="548" stroke="#202322" stroke-width="2"/>
<text x="80" y="590" font-family="Pretendard" font-weight="400" font-size="26" fill="#5e6461">${esc(foot)}</text>
</svg>`;
}

export function renderPng(svg, fontFiles) {
  return new Resvg(svg, { font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Pretendard' }, fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}
