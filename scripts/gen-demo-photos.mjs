// Gera ilustrações fictícias de ambientes (public/demo/*.svg) para os espaços de demonstração.
import { writeFileSync, mkdirSync } from 'node:fs';

const PALETTES = [
  { wall: '#e9efe8', wall2: '#dbe6da', floor: '#c9b79c', floor2: '#b9a585', accent: '#3f8f5f', soft: '#a9cdb6', wood: '#b98d5e' },
  { wall: '#eef0f4', wall2: '#dfe4ec', floor: '#bfc5cf', floor2: '#aab1bd', accent: '#5a6f9c', soft: '#b5c2dc', wood: '#a98a6a' },
  { wall: '#f4eee6', wall2: '#eadfce', floor: '#c7a988', floor2: '#b39370', accent: '#c7794e', soft: '#e7c3a6', wood: '#8f6a48' },
];
const r = (x, y, w, h, f, rx = 0, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${extra}/>`;
const shadow = (x, w, y = 444) => `<ellipse cx="${x + w / 2}" cy="${y}" rx="${w / 2}" ry="9" fill="#000" opacity=".1"/>`;

const room = (p) => `${r(0, 0, 800, 380, p.wall)}<rect x="0" y="0" width="800" height="380" fill="url(#wg)"/>${r(0, 380, 800, 140, p.floor)}${[0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M${i * 140 - 40} 520 L${200 + i * 70} 380" stroke="${p.floor2}" stroke-width="2" opacity=".6"/>`).join('')}${r(0, 372, 800, 10, '#fff', 0, 'opacity=".75"')}`;
const windowEl = (x, y = 70, w = 170, h = 180) => `${r(x - 8, y - 8, w + 16, h + 16, '#fff', 8)}<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="url(#sky)"/><path d="M${x + w / 2} ${y} v${h} M${x} ${y + h / 2} h${w}" stroke="#fff" stroke-width="6"/><path d="M${x} ${y + h + 8} L${x - 90} 520 L${x + w + 30} 520 L${x + w} ${y + h + 8} Z" fill="#fff" opacity=".13"/>`;
const plant = (x, p, s = 1) => `<g transform="translate(${x} 440) scale(${s})">${shadow(-34, 68, 2)}<path d="M-26 -52 h52 l-8 52 h-36 Z" fill="#e8e2d8"/><g fill="${p.accent}"><ellipse cx="-22" cy="-96" rx="15" ry="42" transform="rotate(-24 -22 -96)"/><ellipse cx="22" cy="-100" rx="15" ry="44" transform="rotate(22 22 -100)" opacity=".85"/><ellipse cx="0" cy="-116" rx="14" ry="50"/></g></g>`;
const frame = (x, y, p, w = 90, h = 110) => `${r(x, y, w, h, '#fff', 4)}${r(x + 9, y + 9, w - 18, h - 18, p.soft, 2)}<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${w / 5}" fill="${p.accent}" opacity=".55"/>`;
const sign = (x, y, p) => `<circle cx="${x}" cy="${y}" r="38" fill="${p.accent}"/><path d="M${x - 6} ${y - 20} h12 v14 h14 v12 h-14 v14 h-12 v-14 h-14 v-12 h14 Z" fill="#fff"/>`;
const desk = (x, p, w = 240) => `${shadow(x, w)}${r(x, 318, w, 14, p.wood, 4)}${r(x + 10, 332, 10, 110, '#8a8f95')}${r(x + w - 20, 332, 10, 110, '#8a8f95')}${r(x + w - 96, 332, 76, 70, p.wood, 0, 'opacity=".8"')}${r(x + 40, 252, 84, 54, '#2c3238', 5)}${r(x + 45, 257, 74, 44, p.soft, 2)}${r(x + 76, 306, 12, 12, '#2c3238')}`;
const chair = (x, p, color) => `${shadow(x, 70)}${r(x + 6, 290, 58, 76, color || p.accent, 14)}${r(x, 360, 70, 16, color || p.accent, 8)}${r(x + 8, 376, 6, 66, '#6b7076')}${r(x + 56, 376, 6, 66, '#6b7076')}`;
const maca = (x, p, w = 290) => `${shadow(x, w)}${r(x + 20, 346, 8, 96, '#8a8f95')}${r(x + w - 28, 346, 8, 96, '#8a8f95')}${r(x + 20, 406, w - 40, 6, '#8a8f95')}${r(x, 316, w, 32, p.accent, 12)}${r(x, 310, w, 16, '#fff', 8, 'opacity=".92"')}${r(x + 8, 292, 70, 24, '#fff', 10)}`;
const cabinet = (x, p, h = 190) => `${shadow(x, 120)}${r(x, 442 - h, 120, h, '#fff', 6)}${r(x + 8, 450 - h, 48, h - 16, p.wall2, 3)}${r(x + 64, 450 - h, 48, h - 16, p.wall2, 3)}<circle cx="${x + 50}" cy="${442 - h / 2}" r="3.5" fill="#8a8f95"/><circle cx="${x + 70}" cy="${442 - h / 2}" r="3.5" fill="#8a8f95"/>`;
const stool = (x, p) => `${shadow(x, 56)}${r(x, 376, 56, 14, '#3a4046', 7)}${r(x + 24, 390, 8, 44, '#8a8f95')}${r(x + 6, 432, 44, 8, '#8a8f95', 4)}`;
const dental = (x, p) => `${shadow(x, 300)}${r(x + 110, 396, 90, 46, '#8a8f95', 8)}${r(x + 140, 356, 30, 44, '#8a8f95')}<g fill="${p.accent}"><rect x="${x + 70}" y="330" width="170" height="30" rx="15"/><rect x="${x - 6}" y="262" width="120" height="30" rx="15" transform="rotate(32 ${x + 54} 277)"/><rect x="${x + 224}" y="338" width="86" height="26" rx="13" transform="rotate(24 ${x + 224} 351)"/></g>${r(x - 4, 226, 46, 26, '#fff', 12, `transform="rotate(32 ${x + 19} 239)"`)}<path d="M${x + 250} 442 V150 H${x + 150} v40" stroke="#8a8f95" stroke-width="8" fill="none" stroke-linecap="round"/><ellipse cx="${x + 150}" cy="200" rx="34" ry="14" fill="#fff"/><ellipse cx="${x + 150}" cy="204" rx="24" ry="7" fill="#ffe9a8"/>`;
const sofa = (x, p, w = 300) => `${shadow(x, w)}${r(x, 318, w, 70, p.accent, 16)}${r(x + 12, 366, w - 24, 44, p.soft, 12)}${r(x - 10, 350, 30, 70, p.accent, 12)}${r(x + w - 20, 350, 30, 70, p.accent, 12)}${r(x + 14, 420, 10, 22, '#6b7076')}${r(x + w - 24, 420, 10, 22, '#6b7076')}`;
const counter = (x, p, w = 340) => `${shadow(x, w, 448)}${r(x, 300, w, 144, p.wood, 8)}${r(x + 14, 318, w - 28, 112, '#fff', 4, 'opacity=".18"')}${r(x - 8, 290, w + 16, 16, '#fff', 6)}${r(x + 40, 244, 74, 46, '#2c3238', 5)}${r(x + 45, 249, 64, 36, p.soft, 2)}`;
const lamp = (x) => `${r(x + 18, 250, 6, 190, '#8a8f95')}${r(x, 436, 42, 6, '#8a8f95', 3)}<path d="M${x - 8} 250 h58 l-12 -44 h-34 Z" fill="#fff"/>`;
const trolley = (x, p) => `${shadow(x, 90)}${r(x, 340, 90, 8, '#fff', 3)}${r(x, 390, 90, 8, '#fff', 3)}${r(x + 4, 348, 5, 86, '#8a8f95')}${r(x + 81, 348, 5, 86, '#8a8f95')}${r(x + 14, 322, 22, 18, p.soft, 3)}${r(x + 46, 328, 30, 12, p.accent, 3)}<circle cx="${x + 8}" cy="438" r="5" fill="#3a4046"/><circle cx="${x + 82}" cy="438" r="5" fill="#3a4046"/>`;
const shelf = (x, p) => `${r(x, 150, 150, 8, p.wood, 3)}${[0, 1, 2, 3, 4].map((i) => r(x + 12 + i * 24, 150 - 40 - (i % 2) * 8, 16, 40 + (i % 2) * 8, [p.accent, p.soft, '#fff', p.wood, p.accent][i], 2)).join('')}`;

const SCENES = {
  recepcao: (p) => room(p) + sign(400, 150, p) + windowEl(60) + counter(230, p) + plant(660, p, 1.15) + frame(640, 110, p),
  consultorio: (p) => room(p) + windowEl(560) + shelf(90, p) + desk(120, p) + chair(390, p) + chair(40, p, '#3a4046') + plant(720, p),
  maca: (p) => room(p) + windowEl(80) + maca(250, p) + cabinet(610, p) + stool(170, p) + frame(350, 100, p, 110, 90),
  odonto: (p) => room(p) + windowEl(580) + dental(210, p) + cabinet(40, p, 150) + stool(560, p) + frame(90, 90, p),
  ampla: (p) => room(p) + windowEl(315) + maca(40, p, 250) + desk(470, p, 220) + chair(720, p) + plant(360, p, 0.9),
  espera: (p) => room(p) + frame(120, 100, p) + frame(240, 120, p, 80, 90) + sofa(90, p) + windowEl(520) + plant(460, p, 1.1) + chair(600, p) + chair(690, p),
  procedimentos: (p) => room(p) + windowEl(90, 70, 140, 160) + maca(270, p) + lamp(210) + trolley(600, p) + cabinet(690, p, 210) + sign(420, 130, p),
  fachada: (p) => `<rect width="800" height="520" fill="url(#sky)"/>${r(0, 430, 800, 90, '#c9ccd1')}${r(0, 424, 800, 10, '#e6e8eb')}${r(110, 110, 580, 320, p.wall, 10)}${r(110, 110, 580, 56, p.accent, 10)}${r(110, 150, 580, 16, p.accent)}${sign(400, 138, { accent: '#fff' }).replace('fill="#fff"/>', `fill="${p.accent}"/>`)}${r(330, 250, 140, 180, '#2c3238', 4)}${r(338, 258, 60, 172, '#bfe0f0', 2)}${r(402, 258, 60, 172, '#bfe0f0', 2)}${[150, 240, 500, 590].map((x) => r(x, 220, 70, 90, '#fff', 4) + r(x + 6, 226, 58, 78, '#bfe0f0', 2)).join('')}${plant(60, p, 1.5)}${plant(742, p, 1.3)}`,
};

mkdirSync('public/demo', { recursive: true });
let n = 0;
for (const [name, fn] of Object.entries(SCENES)) {
  PALETTES.forEach((p, i) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.wall2}" stop-opacity=".9"/><stop offset="1" stop-color="${p.wall}" stop-opacity="0"/></linearGradient><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8d4ee"/><stop offset="1" stop-color="#e6f3fa"/></linearGradient></defs>${fn(p)}</svg>`;
    writeFileSync(`public/demo/${name}-${i + 1}.svg`, svg);
    n++;
  });
}
console.log(`${n} ilustrações geradas.`);
