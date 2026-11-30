// Generates the monochrome placeholder artwork in public/placeholders.
// These stand in for real photography until you upload your own shoots from the admin panel.
//   node scripts/make-placeholders.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'placeholders');
mkdirSync(out, { recursive: true });

const tones = {
  black: { fill: '#0e0e0e', shade: '#1c1c1c', bg: '#e9e7e1', ink: '#f2f0ea' },
  white: { fill: '#f4f2ec', shade: '#dcd9d0', bg: '#cfccc4', ink: '#0e0e0e' },
  charcoal: { fill: '#3a3a3c', shade: '#2b2b2d', bg: '#e4e2dc', ink: '#f2f0ea' },
  grey: { fill: '#9a9a96', shade: '#858581', bg: '#ecebe6', ink: '#0e0e0e' },
  sand: { fill: '#cfc6b4', shade: '#bdb39f', bg: '#efede8', ink: '#0e0e0e' },
};

const shapes = {
  tee: {
    body: 'M300 250 L140 320 L60 520 L170 570 L210 480 L210 1010 L690 1010 L690 480 L730 570 L840 520 L760 320 L600 250 Q450 340 300 250 Z',
    neck: 'M300 250 Q450 340 600 250 Q450 300 300 250 Z',
    extra: '',
  },
  hoodie: {
    body: 'M290 270 L120 350 L40 800 L150 830 L200 560 L200 1020 L700 1020 L700 560 L750 830 L860 800 L780 350 L610 270 Q450 380 290 270 Z',
    neck: 'M290 270 Q300 130 450 120 Q600 130 610 270 Q450 400 290 270 Z',
    extra: '<path d="M300 760 L600 760 L640 930 L260 930 Z" fill="none" stroke="SHADE" stroke-width="6"/><path d="M200 990 L700 990" stroke="SHADE" stroke-width="10"/><path d="M420 330 L415 470 M480 330 L485 470" stroke="INK" stroke-width="5" opacity=".5"/>',
  },
  sweat: {
    body: 'M300 250 L130 330 L50 800 L160 830 L205 560 L205 1010 L695 1010 L695 560 L740 830 L850 800 L770 330 L600 250 Q450 330 300 250 Z',
    neck: 'M300 250 Q450 330 600 250 Q450 290 300 250 Z',
    extra: '<path d="M205 975 L695 975" stroke="SHADE" stroke-width="12"/><path d="M68 780 L168 808 M832 780 L732 808" stroke="SHADE" stroke-width="10"/>',
  },
};

function garment(type, tone, view) {
  const t = tones[tone];
  const s = shapes[type];
  const extra = (view === 'front' || type !== 'hoodie' ? s.extra : s.extra.replace(/<path d="M420.*?\/>/, '').replace(/<path d="M300 760.*?\/>/, '')).replaceAll('SHADE', t.shade).replaceAll('INK', t.ink);
  const print =
    view === 'front'
      ? `<text x="330" y="430" font-family="Arial Black, Helvetica, sans-serif" font-weight="900" font-size="34" letter-spacing="8" fill="${t.ink}" opacity=".9">JIVE</text>`
      : `<text x="450" y="560" text-anchor="middle" font-family="Arial Black, Helvetica, sans-serif" font-weight="900" font-size="150" letter-spacing="10" fill="${t.ink}" opacity=".92">JIVE</text>
         <text x="450" y="620" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="22" letter-spacing="12" fill="${t.ink}" opacity=".7">PREMIUM STREETWEAR</text>
         <rect x="250" y="655" width="400" height="3" fill="${t.ink}" opacity=".5"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1200" role="img" aria-label="JIVE ${type} placeholder, ${tone}, ${view}">
<rect width="900" height="1200" fill="${t.bg}"/>
<ellipse cx="450" cy="1085" rx="300" ry="22" fill="#000" opacity=".08"/>
<path d="${s.body}" fill="${t.fill}"/>
<path d="${s.neck}" fill="${t.shade}"/>
${extra}
${print}
<text x="40" y="1170" font-family="Helvetica, Arial, sans-serif" font-size="18" letter-spacing="4" fill="#000" opacity=".35">${view.toUpperCase()} — PLACEHOLDER</text>
</svg>`;
}

for (const type of Object.keys(shapes)) for (const tone of Object.keys(tones)) for (const view of ['front', 'back']) writeFileSync(join(out, `${type}-${tone}-${view}.svg`), garment(type, tone, view));

function banner(w, h, { bg, ink, big, small, align = 'left' }) {
  const x = align === 'left' ? w * 0.06 : w / 2;
  const anchor = align === 'left' ? 'start' : 'middle';
  const size = Math.round(Math.min(w / 4.2, h / 2.4));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="JIVE banner placeholder">
<defs><pattern id="g" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="${bg}"/><circle cx="1" cy="1" r=".6" fill="${ink}" opacity=".08"/></pattern></defs>
<rect width="${w}" height="${h}" fill="url(#g)"/>
<text x="${x}" y="${h * 0.72}" text-anchor="${anchor}" font-family="Arial Black, Helvetica, sans-serif" font-weight="900" font-size="${size}" letter-spacing="${size / 12}" fill="${ink}" opacity=".1">${big}</text>
<rect x="${w - w * 0.3}" y="0" width="${w * 0.3}" height="${h}" fill="${ink}" opacity=".05"/>
<text x="${w - 30}" y="${h - 30}" text-anchor="end" font-family="Helvetica, Arial, sans-serif" font-size="${Math.max(14, w / 90)}" letter-spacing="4" fill="${ink}" opacity=".45">${small}</text>
</svg>`;
}

const dark = { bg: '#0e0e0e', ink: '#f2f0ea' };
const light = { bg: '#dedbd3', ink: '#0e0e0e' };
writeFileSync(join(out, 'hero-1.svg'), banner(2400, 1100, { ...dark, big: 'JIVE', small: 'REPLACE WITH CAMPAIGN PHOTO — 2400 × 1100' }));
writeFileSync(join(out, 'hero-1-mobile.svg'), banner(900, 1300, { ...dark, big: 'JIVE', small: 'CAMPAIGN PHOTO — 900 × 1300', align: 'center' }));
writeFileSync(join(out, 'hero-2.svg'), banner(2400, 1100, { ...light, big: '240GSM', small: 'REPLACE WITH CAMPAIGN PHOTO — 2400 × 1100' }));
writeFileSync(join(out, 'hero-2-mobile.svg'), banner(900, 1300, { ...light, big: '240', small: 'CAMPAIGN PHOTO — 900 × 1300', align: 'center' }));
writeFileSync(join(out, 'video-banner.svg'), banner(2400, 1000, { bg: '#1c1c1c', ink: '#f2f0ea', big: 'MOVE', small: 'REPLACE WITH LOOPING VIDEO OR PHOTO — 2400 × 1000' }));
writeFileSync(join(out, 'promo-hoodie.svg'), banner(2400, 900, { bg: '#2b2b2d', ink: '#f2f0ea', big: 'HOODIE', small: 'REPLACE WITH PROMO PHOTO — 2400 × 900' }));
writeFileSync(join(out, 'story.svg'), banner(1200, 1500, { ...light, big: 'JV', small: 'BRAND STORY PHOTO — 1200 × 1500', align: 'center' }));
console.log('Placeholders written to', out);
