// Tegner app-ikonene som PNG og SVG uten ekstra pakker. Kjør: node scripts/lag-ikoner.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const BG = [18, 23, 26];
const FG = [126, 217, 170];
// Tre stolper som stiger jevnt: [x, y, bredde, høyde] i et felt på 100 × 100.
const BARS = [[24, 54, 13, 22], [43.5, 40, 13, 36], [63, 26, 13, 50]];

const inRounded = (px, py, x, y, w, h, r) => {
  if (px < x || py < y || px > x + w || py > y + h) return false;
  const dx = Math.max(x + r - px, px - (x + w - r), 0);
  const dy = Math.max(y + r - py, py - (y + h - r), 0);
  return dx * dx + dy * dy <= r * r;
};

function png(size, { rounded, scale }) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const n = 3;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let a = 0, f = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const u = ((x + (i + 0.5) / n) / size) * 100, v = ((y + (j + 0.5) / n) / size) * 100;
      if (rounded && !inRounded(u, v, 0, 0, 100, 100, 22)) continue;
      a++;
      const su = (u - 50) / scale + 50, sv = (v - 50) / scale + 50;
      if (BARS.some(([bx, by, w, h]) => inRounded(su, sv, bx, by, w, h, 5))) f++;
    }
    const o = y * (size * 4 + 1) + 1 + x * 4, m = a ? f / a : 0;
    for (let c = 0; c < 3; c++) raw[o + c] = Math.round(BG[c] * (1 - m) + FG[c] * m);
    raw[o + 3] = Math.round((a / (n * n)) * 255);
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4);
  head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

writeFileSync('public/ikon-192.png', png(192, { rounded: true, scale: 1 }));
writeFileSync('public/ikon-512.png', png(512, { rounded: true, scale: 1 }));
writeFileSync('public/ikon-180.png', png(180, { rounded: false, scale: 1 }));
writeFileSync('public/ikon-maskable-512.png', png(512, { rounded: false, scale: 0.8 }));
const rects = BARS.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="rgb(${FG})"/>`).join('');
writeFileSync('public/ikon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="rgb(${BG})"/>${rects}</svg>`);
