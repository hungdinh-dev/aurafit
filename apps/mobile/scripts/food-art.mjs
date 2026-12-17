// Draws the 10 temporary dish pictures in public/food-images/<builtin id>.svg (NUT-19, PO 17/12):
// flat-lay illustrations used until the admin uploads real photos. `node scripts/food-art.mjs`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'food-images');
const W = 480;
const H = 320;

// ------------------------------------------------------------------ helpers
const rnd = (() => {
  let s = 7;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
})();
const f = (n) => Math.round(n * 10) / 10;

const defs = (bgA, bgB) => `<defs>
<radialGradient id="bg" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="${bgA}"/><stop offset="1" stop-color="${bgB}"/></radialGradient>
<radialGradient id="plate" cx="45%" cy="40%" r="65%"><stop offset="0" stop-color="#ffffff"/><stop offset=".8" stop-color="#eeeae2"/><stop offset="1" stop-color="#d9d3c7"/></radialGradient>
<radialGradient id="shine" cx="35%" cy="30%" r="60%"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id="soft"><feGaussianBlur stdDeviation="1.2"/></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>`;

/** Wood grain lines across the table. */
const grain = (color, n = 14) =>
  Array.from({ length: n }, (_, i) => {
    const y = (i + 0.5) * (H / n) + (rnd() - 0.5) * 8;
    return `<path d="M0 ${f(y)} C ${f(W * 0.3)} ${f(y + (rnd() - 0.5) * 14)}, ${f(W * 0.7)} ${f(y + (rnd() - 0.5) * 14)}, ${W} ${f(y + (rnd() - 0.5) * 6)}" stroke="${color}" stroke-width="${f(1 + rnd() * 1.6)}" fill="none" opacity=".35"/>`;
  }).join('');

const shadow = (cx, cy, rx, ry = rx) => `<ellipse cx="${cx + 6}" cy="${cy + 10}" rx="${rx}" ry="${ry}" fill="#000" opacity=".35" filter="url(#sh)"/>`;
const plate = (cx, cy, r) =>
  `${shadow(cx, cy, r)}<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#plate)"/><circle cx="${cx}" cy="${cy}" r="${f(r * 0.78)}" fill="none" stroke="#d8d1c4" stroke-width="2"/>`;
const ovalPlate = (cx, cy, rx, ry) =>
  `${shadow(cx, cy, rx, ry)}<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#plate)"/><ellipse cx="${cx}" cy="${cy}" rx="${f(rx * 0.82)}" ry="${f(ry * 0.78)}" fill="none" stroke="#d8d1c4" stroke-width="2"/>`;
/** Ceramic bowl seen from above: rim (with a blue line) and its contents' disc. */
const bowl = (cx, cy, r, rim = '#f6f3ee', line = '#2f6db3') =>
  `${shadow(cx, cy, r)}<circle cx="${cx}" cy="${cy}" r="${r}" fill="${rim}"/><circle cx="${cx}" cy="${cy}" r="${f(r - 4)}" fill="none" stroke="${line}" stroke-width="2.5"/><circle cx="${cx}" cy="${cy}" r="${f(r * 0.86)}" fill="#e7e1d6"/>`;
const chopsticks = (x, y, len, angle, color = '#8a5a2b') =>
  `<g transform="rotate(${angle} ${x} ${y})" opacity=".95"><rect x="${x}" y="${y}" width="${len}" height="7" rx="3.5" fill="${color}"/><rect x="${x}" y="${y + 13}" width="${len}" height="7" rx="3.5" fill="${color}"/></g>`;
const leaf = (x, y, s, rot, color = '#3f9b3a') =>
  `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${s})" d="M0 0 C 6 -8, 18 -8, 24 0 C 18 8, 6 8, 0 0 Z" fill="${color}"/><path transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${s})" d="M1 0 L 22 0" stroke="#2c7a2a" stroke-width="1"/>`;
const herbs = (cx, cy, spread, n, color) =>
  Array.from({ length: n }, () => leaf(cx + (rnd() - 0.5) * spread, cy + (rnd() - 0.5) * spread * 0.7, 0.6 + rnd() * 0.5, rnd() * 360, color)).join('');
const scallion = (cx, cy, spread, n) =>
  Array.from({ length: n }, () => {
    const x = cx + (rnd() - 0.5) * spread;
    const y = cy + (rnd() - 0.5) * spread * 0.8;
    const r = 3 + rnd() * 2;
    return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="none" stroke="#5cb848" stroke-width="2.4"/>`;
  }).join('');
const chili = (cx, cy, spread, n) =>
  Array.from({ length: n }, () => {
    const x = cx + (rnd() - 0.5) * spread;
    const y = cy + (rnd() - 0.5) * spread * 0.8;
    return `<circle cx="${f(x)}" cy="${f(y)}" r="4.5" fill="#d62f22"/><circle cx="${f(x)}" cy="${f(y)}" r="1.6" fill="#f7d36b"/>`;
  }).join('');
const limeWedge = (x, y, rot, s = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"><path d="M-26 0 A 26 26 0 0 1 26 0 Z" fill="#6fb33a"/><path d="M-22 0 A 22 22 0 0 1 22 0 Z" fill="#cfe9a2"/><path d="M0 0 L -15 -15 M0 0 L 0 -21 M0 0 L 15 -15" stroke="#a6d071" stroke-width="2"/></g>`;
const cucumber = (x, y, r = 13) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#3d8f3a"/><circle cx="${x}" cy="${y}" r="${r - 2.5}" fill="#d8efc0"/><circle cx="${x}" cy="${y}" r="${f(r * 0.45)}" fill="#b9de94"/>`;
const tomatoSlice = (x, y, r = 14) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#e0412f"/><circle cx="${x}" cy="${y}" r="${r - 3}" fill="#f0684f"/>${[0, 120, 240]
    .map((a) => `<ellipse cx="${f(x + Math.cos((a * Math.PI) / 180) * r * 0.45)}" cy="${f(y + Math.sin((a * Math.PI) / 180) * r * 0.45)}" rx="3.5" ry="2.2" fill="#f7c36a" transform="rotate(${a} ${f(x + Math.cos((a * Math.PI) / 180) * r * 0.45)} ${f(y + Math.sin((a * Math.PI) / 180) * r * 0.45)})"/>`)
    .join('')}`;
const friedEgg = (x, y, s = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-34 -6 C -36 -28, -10 -36, 8 -30 C 30 -26, 40 -8, 34 10 C 28 30, 2 34, -16 28 C -34 22, -32 10, -34 -6 Z" fill="#fffdf6"/><circle cx="2" cy="-1" r="14" fill="#f6a91c"/><circle cx="-2" cy="-5" r="5" fill="#ffd36a" opacity=".8"/></g>`;
const ricePile = (cx, cy, rx, ry, n = 140) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#f7f4ec"/>` +
  Array.from({ length: n }, () => {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd());
    const x = cx + Math.cos(a) * rx * d * 0.95;
    const y = cy + Math.sin(a) * ry * d * 0.95;
    return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="3.6" ry="1.6" fill="${rnd() > 0.5 ? '#ffffff' : '#e9e3d4'}" transform="rotate(${f(rnd() * 180)} ${f(x)} ${f(y)})"/>`;
  }).join('');
const noodles = (cx, cy, r, n, color = '#f4ecd8') =>
  Array.from({ length: n }, () => {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * r * 0.7;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    const len = 30 + rnd() * 40;
    const b = rnd() * Math.PI;
    return `<path d="M${f(x)} ${f(y)} q ${f(Math.cos(b) * len * 0.5 + 8)} ${f(Math.sin(b) * len * 0.5 - 8)} ${f(Math.cos(b) * len)} ${f(Math.sin(b) * len)}" stroke="${color}" stroke-width="3.2" stroke-linecap="round" fill="none" opacity=".95"/>`;
  }).join('');

const svg = (bg, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${defs(...bg)}${body}</svg>\n`;

// ------------------------------------------------------------------ dishes
const DISHES = {
  'pho-bo': () =>
    svg(['#6e4a30', '#3e2918'], `${grain('#2a1a0e')}
${bowl(230, 165, 128)}
<circle cx="230" cy="165" r="104" fill="#c9893f"/><circle cx="230" cy="165" r="104" fill="url(#shine)"/>
${noodles(230, 165, 100, 26)}
${[[-40, -30, 20], [10, -48, -15], [48, -12, 35], [-20, 22, 60], [30, 34, -40]].map(([dx, dy, r]) => `<g transform="translate(${230 + dx} ${165 + dy}) rotate(${r})"><ellipse rx="30" ry="15" fill="#9b5a4a"/><ellipse rx="24" ry="10" fill="#b87563"/><path d="M-22 -2 Q 0 4 22 -2" stroke="#e1b3a4" stroke-width="2" fill="none"/></g>`).join('')}
${scallion(230, 165, 150, 16)}${herbs(205, 140, 90, 9, '#3f9b3a')}
<circle cx="268" cy="196" r="12" fill="none" stroke="#f2efe6" stroke-width="3"/><circle cx="196" cy="118" r="10" fill="none" stroke="#f2efe6" stroke-width="3"/>
${chopsticks(300, 40, 190, 28)}
${limeWedge(405, 250, -20)}${chili(420, 205, 40, 4)}`),

  'com-tam-suon': () =>
    svg(['#e9d7b8', '#b99b70'], `
${ovalPlate(225, 165, 190, 128)}
${ricePile(170, 175, 92, 72, 170)}
<g transform="translate(290 150) rotate(-12)"><path d="M-70 -10 C -60 -48, 10 -56, 54 -40 C 84 -28, 82 10, 60 30 C 30 52, -30 50, -58 32 C -76 20, -76 4, -70 -10 Z" fill="#8a3f1c"/><path d="M-62 -8 C -52 -40, 8 -46, 48 -32 C 72 -22, 72 8, 54 24 C 28 42, -26 42, -50 26 C -66 16, -66 2, -62 -8 Z" fill="#a85226"/>
${[-40, -18, 4, 26, 48].map((x) => `<path d="M${x} -38 L ${x + 14} 36" stroke="#5a250e" stroke-width="5" stroke-linecap="round" opacity=".7"/>`).join('')}<path d="M-30 -30 C -10 -40, 20 -40, 40 -30" stroke="#f0c070" stroke-width="3" fill="none" opacity=".5"/></g>
${friedEgg(165, 100, 0.8)}
${cucumber(325, 230)}${cucumber(350, 222)}${cucumber(300, 238)}${tomatoSlice(372, 205, 13)}
${scallion(240, 210, 40, 6)}
${shadow(415, 70, 34)}<circle cx="415" cy="70" r="34" fill="#f6f3ee"/><circle cx="415" cy="70" r="26" fill="#c77f2f"/><circle cx="415" cy="70" r="26" fill="url(#shine)"/>${chili(415, 70, 26, 3)}`),

  'banh-mi-op-la-dia': () =>
    svg(['#5c6670', '#2c3238'], `
${shadow(205, 170, 122)}<rect x="300" y="155" width="150" height="26" rx="13" fill="#1f1f1f" transform="rotate(-28 300 168)"/>
<circle cx="205" cy="170" r="122" fill="#2a2a2a"/><circle cx="205" cy="170" r="108" fill="#3a3a3a"/><circle cx="205" cy="170" r="108" fill="url(#shine)" opacity=".4"/>
${friedEgg(170, 130, 1.05)}${friedEgg(245, 185, 1.05)}
<path d="M120 200 C 118 178, 150 170, 165 186 C 178 200, 160 222, 140 220 C 126 219, 121 210, 120 200 Z" fill="#b07a54"/><path d="M128 198 C 130 186, 150 182, 158 192" stroke="#cf9d78" stroke-width="3" fill="none"/>
${[[230, 100], [265, 118], [150, 238], [205, 250]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="15" fill="#c2453a"/><circle cx="${x}" cy="${y}" r="11" fill="#e07a68"/><circle cx="${x - 3}" cy="${y - 3}" r="3" fill="#f6b8a8"/>`).join('')}
${scallion(205, 170, 150, 10)}
<g transform="translate(395 175) rotate(78)">${shadow(0, 0, 120, 32)}<path d="M-125 0 C -125 -30, 125 -34, 125 0 C 125 30, -125 32, -125 0 Z" fill="#d99a4a"/><path d="M-120 -4 C -110 -24, 110 -28, 120 -4" fill="#efc07a" opacity=".7"/>${[-80, -40, 0, 40, 80].map((x) => `<path d="M${x - 14} -12 Q ${x} -22 ${x + 14} -10" stroke="#b97830" stroke-width="5" fill="none" stroke-linecap="round"/>`).join('')}</g>`),

  'uc-ga': () =>
    svg(['#cfd8cf', '#93a597'], `
${plate(225, 160, 140)}
${[0, 1, 2, 3, 4].map((i) => `<g transform="translate(${150 + i * 34} ${150 + i * 6}) rotate(${-14 + i * 3})"><path d="M-14 -58 C 4 -62, 20 -50, 18 -20 L 16 52 C 6 62, -14 62, -18 50 L -22 -30 C -22 -48, -20 -56, -14 -58 Z" fill="#e8c9a0"/><path d="M-10 -50 C 2 -54, 12 -46, 12 -24 L 10 44" stroke="#f6e2c6" stroke-width="5" fill="none"/>${[-30, -4, 22].map((y) => `<path d="M-20 ${y} L 18 ${y - 10}" stroke="#9a6236" stroke-width="5" stroke-linecap="round" opacity=".75"/>`).join('')}</g>`).join('')}
${[[300, 95], [330, 125], [312, 160], [285, 120]].map(([x, y]) => `<g><path d="M${x} ${y + 10} L ${x + 4} ${y + 30}" stroke="#7fae4a" stroke-width="8" stroke-linecap="round"/>${Array.from({ length: 7 }, (_, k) => `<circle cx="${f(x + Math.cos(k) * 12)}" cy="${f(y + Math.sin(k) * 9)}" r="${f(9 + rnd() * 3)}" fill="${k % 2 ? '#2f7d32' : '#3f9a3b'}"/>`).join('')}</g>`).join('')}
${[[150, 230], [180, 250], [130, 205]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="#d8352a"/><circle cx="${x - 4}" cy="${y - 4}" r="4" fill="#fff" opacity=".45"/><path d="M${x - 3} ${y - 13} l 3 4 l 3 -4" stroke="#3f8a2a" stroke-width="2.5" fill="none"/>`).join('')}
<g transform="translate(385 250) rotate(-30)"><ellipse rx="34" ry="20" fill="#f2d03b"/><ellipse rx="28" ry="15" fill="#fbeaa0"/></g>
${herbs(345, 215, 40, 4, '#4e9a46')}`),

  'trung-luoc': () =>
    svg(['#f0e2c8', '#c8ad84'], `
${plate(230, 160, 132)}
${[[175, 110, -20, '#f4ece0'], [270, 105, 25, '#e9d3b4']].map(([x, y, r, c]) => `${shadow(x, y, 34, 26)}<ellipse cx="${x}" cy="${y}" rx="36" ry="28" fill="${c}" transform="rotate(${r} ${x} ${y})"/><ellipse cx="${x - 10}" cy="${y - 8}" rx="12" ry="7" fill="#fff" opacity=".6" transform="rotate(${r} ${x} ${y})"/>`).join('')}
${[[175, 205, -12], [280, 200, 18]].map(([x, y, r]) => `<g transform="translate(${x} ${y}) rotate(${r})"><ellipse rx="44" ry="32" fill="#fbf8f1"/><ellipse rx="44" ry="32" fill="none" stroke="#e4dccb" stroke-width="2"/><circle r="19" fill="#f5b52a"/><circle r="12" fill="#f8c94e"/><circle cx="-5" cy="-5" r="4" fill="#ffe39a"/></g>`).join('')}
${Array.from({ length: 40 }, () => `<circle cx="${f(150 + rnd() * 160)}" cy="${f(180 + rnd() * 60)}" r="${f(0.8 + rnd() * 1.2)}" fill="${rnd() > 0.5 ? '#3a3a3a' : '#ffffff'}" opacity=".7"/>`).join('')}
${shadow(410, 255, 26)}<circle cx="410" cy="255" r="26" fill="#f6f3ee"/><circle cx="410" cy="255" r="19" fill="#ece7df"/>${Array.from({ length: 30 }, () => `<circle cx="${f(398 + rnd() * 24)}" cy="${f(244 + rnd() * 22)}" r="1.4" fill="#fff"/>`).join('')}`),

  'com-trang': () =>
    svg(['#3d5266', '#1d2834'], `
${bowl(220, 165, 118, '#fbfaf7', '#b2352b')}
${ricePile(220, 165, 98, 98, 260)}<circle cx="220" cy="165" r="98" fill="url(#shine)"/>
${chopsticks(320, 70, 170, 52, '#1e1e1e')}
${shadow(410, 250, 40)}<circle cx="410" cy="250" r="40" fill="#fbfaf7"/><circle cx="410" cy="250" r="30" fill="#7b3a1c"/><circle cx="410" cy="250" r="30" fill="url(#shine)"/>`),

  'bun-cha': () =>
    svg(['#7a5a3a', '#432f1d'], `${grain('#2e1f12', 12)}
${bowl(150, 170, 104)}
<circle cx="150" cy="170" r="88" fill="#d79a52"/><circle cx="150" cy="170" r="88" fill="url(#shine)"/>
${[[120, 140], [175, 150], [140, 200], [190, 200]].map(([x, y]) => `<g><ellipse cx="${x}" cy="${y}" rx="22" ry="18" fill="#7a3a1a"/><ellipse cx="${x - 4}" cy="${y - 4}" rx="15" ry="11" fill="#9a4d22"/><path d="M${x - 14} ${y + 2} L ${x + 14} ${y - 6}" stroke="#4a1f0a" stroke-width="3"/></g>`).join('')}
${[[105, 190], [180, 120]].map(([x, y]) => `<g transform="translate(${x} ${y}) rotate(25)"><rect x="-26" y="-9" width="52" height="18" rx="6" fill="#8e3f1e"/><path d="M-20 -3 h 40" stroke="#c8743c" stroke-width="3"/></g>`).join('')}
<g opacity=".9">${[[110, 125], [195, 175], [160, 225]].map(([x, y]) => `<path d="M${x} ${y} l 18 4 l -4 12 Z" fill="#f2b98a"/>`).join('')}</g>${chili(150, 170, 90, 4)}
${plate(345, 120, 92)}
${[[320, 100], [365, 95], [345, 140]].map(([x, y]) => `<g>${noodles(x, y, 34, 14, '#fbf8f0')}</g>`).join('')}
${plate(375, 255, 62)}${herbs(375, 255, 80, 16, '#3c9a3a')}${herbs(365, 250, 60, 8, '#62b54c')}`),

  'goi-cuon': () =>
    svg(['#cdddd3', '#8fae9d'], `
${ovalPlate(215, 170, 190, 120)}
${[[150, 150, -18], [225, 165, -18], [300, 180, -18]].map(([x, y, r]) => `<g transform="translate(${x} ${y}) rotate(${r})">${shadow(0, 0, 34, 70)}<rect x="-34" y="-78" width="68" height="156" rx="34" fill="#f4efe6" opacity=".95"/>
<rect x="-30" y="-74" width="60" height="148" rx="30" fill="#dfe9d6" opacity=".7"/>${leaf(-22, -30, 1.4, 70, '#5aa84a')}${leaf(-18, 20, 1.3, 110, '#3f9a3a')}
${[-44, 0, 44].map((dy) => `<path d="M-18 ${dy} C -18 ${dy - 22}, 18 ${dy - 22}, 18 ${dy} C 12 ${dy - 10}, -12 ${dy - 10}, -18 ${dy} Z" fill="#f08a5d"/><path d="M-14 ${dy - 4} C -6 ${dy - 14}, 6 ${dy - 14}, 14 ${dy - 4}" stroke="#fff" stroke-width="2" fill="none" opacity=".7"/>`).join('')}
<rect x="-30" y="-74" width="60" height="148" rx="30" fill="#fff" opacity=".25"/><path d="M-20 -60 C -10 -70, 10 -70, 20 -60" stroke="#fff" stroke-width="3" fill="none" opacity=".6"/></g>`).join('')}
${shadow(415, 75, 42)}<circle cx="415" cy="75" r="42" fill="#f6f3ee"/><circle cx="415" cy="75" r="33" fill="#6a3a1e"/><circle cx="415" cy="75" r="33" fill="url(#shine)"/>${Array.from({ length: 9 }, () => `<ellipse cx="${f(400 + rnd() * 30)}" cy="${f(62 + rnd() * 26)}" rx="4" ry="3" fill="#e0b57a"/>`).join('')}${chili(415, 75, 26, 2)}`),

  'khoai-lang': () =>
    svg(['#8c6440', '#4e3520'], `${grain('#3a2614', 12)}
${shadow(240, 175, 190, 110)}<rect x="55" y="75" width="370" height="200" rx="26" fill="#c99a62"/><rect x="55" y="75" width="370" height="200" rx="26" fill="url(#shine)" opacity=".5"/>${Array.from({ length: 6 }, (_, i) => `<path d="M70 ${100 + i * 30} C 180 ${95 + i * 30}, 300 ${108 + i * 30}, 410 ${98 + i * 30}" stroke="#a87a45" stroke-width="2" fill="none" opacity=".6"/>`).join('')}
<g transform="translate(180 130) rotate(-12)"><path d="M-95 0 C -90 -38, 60 -50, 100 -12 C 120 8, 90 36, 40 40 C -20 46, -100 34, -95 0 Z" fill="#8a2e3e"/><path d="M-70 -10 C -40 -30, 40 -36, 80 -14" stroke="#b25062" stroke-width="5" fill="none" opacity=".7"/>${[[-40, 10], [20, -14], [50, 18]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.5" fill="#5a1a26"/>`).join('')}</g>
<g transform="translate(275 210) rotate(8)"><path d="M-100 4 C -96 -34, 40 -46, 96 -14 C 116 4, 92 34, 40 38 C -20 44, -104 34, -100 4 Z" fill="#8a2e3e"/><ellipse cx="90" cy="2" rx="26" ry="30" fill="#f0a640"/><ellipse cx="90" cy="2" rx="20" ry="24" fill="#f6bb55"/><ellipse cx="86" cy="-6" rx="7" ry="9" fill="#fbd98c" opacity=".8"/></g>
<g transform="translate(395 230) rotate(15)"><ellipse rx="30" ry="34" fill="#8a2e3e"/><ellipse rx="25" ry="29" fill="#f0a640"/><ellipse rx="19" ry="22" fill="#f6bb55"/><ellipse cx="-5" cy="-8" rx="7" ry="9" fill="#fbd98c" opacity=".8"/></g>`),

  chuoi: () =>
    svg(['#9cc3c8', '#5c8a90'], `
${shadow(240, 175, 175, 80)}
${[[-28, '#f2c62e'], [-10, '#f6cf3a'], [8, '#f3c42a'], [26, '#efbd25']].map(([dy, c], i) => `<g transform="translate(240 ${175 + dy}) rotate(${-4 + i * 3})"><path d="M-170 -10 C -110 60, 110 60, 165 -20 C 170 -28, 158 -34, 150 -26 C 100 22, -100 26, -158 -18 C -164 -24, -174 -18, -170 -10 Z" fill="${c}"/><path d="M-150 -8 C -90 34, 90 34, 150 -18" stroke="#fff2a8" stroke-width="4" fill="none" opacity=".55"/><path d="M-160 -14 C -100 44, 100 44, 158 -24" stroke="#c9961a" stroke-width="2" fill="none" opacity=".5"/><circle cx="160" cy="-24" r="6" fill="#3e3018"/></g>`).join('')}
<path d="M58 150 C 40 140, 30 170, 50 182 L 80 182 L 82 160 Z" fill="#6b8a2a"/><path d="M40 160 L 80 172" stroke="#4a6216" stroke-width="5"/>
${[[200, 175], [300, 190], [130, 165]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#7a5a1a" opacity=".5"/>`).join('')}`),
};

mkdirSync(OUT, { recursive: true });
for (const [id, draw] of Object.entries(DISHES)) {
  writeFileSync(join(OUT, `${id}.svg`), draw());
  console.log(id);
}
