/** Dev tool: writes a contact sheet of every portrait to the given HTML path. */
import { writeFileSync } from 'node:fs';
import { spriteRects, spriteSize } from '../../src/ui/pixel/sprite';
import { portraitPalette, portraitSprite, SKINS, type PortraitSpec } from '../../src/ui/pixel/art';
import { AVATARS, botPortrait } from '../../src/ui/pixel/avatars';
import { ROSTER } from '../../src/bots/roster';

const svg = (spec: PortraitSpec, px = 4, blink = false) => {
  const sp = portraitSprite(spec, blink);
  const { w, h } = spriteSize(sp);
  const rects = spriteRects(sp, portraitPalette(spec)).map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="1" fill="${r.fill}"/>`).join('');
  return `<svg width="${w * px}" height="${h * px}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" style="background:#3a3346">${rects}</svg>`;
};
const cell = (label: string, s: string) => `<div class="c">${s}<div>${label}</div></div>`;
const hairs = ['none', 'short', 'long', 'spiky', 'bun', 'fringe', 'curly'] as const;
const accs = ['none', 'glasses', 'crown', 'horns', 'helmet', 'hood', 'tophat', 'headband', 'bow', 'jester'] as const;
const base: PortraitSpec = { hair: 'short', accessory: 'none', skin: SKINS[1]!, hairColor: '#8a4b2a', outfit: '#3f6fb0', accent: '#e0552d' };
let html = `<html><body style="background:#15121c;color:#ddd;font:12px sans-serif"><style>.g{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}.c{text-align:center}</style>`;
html += '<h3>Avatars</h3><div class="g">' + AVATARS.map((a) => cell(a.name, svg(a.portrait))).join('') + cell('blink', svg(AVATARS[0]!.portrait, 4, true)) + '</div>';
html += '<h3>Bots</h3><div class="g">' + ROSTER.map((b) => cell(b.name, svg(botPortrait(b), 3))).join('') + '</div>';
html += '<h3>Hair</h3><div class="g">' + hairs.map((h) => cell(h, svg({ ...base, hair: h }, 3))).join('') + cell('moustache', svg({ ...base, facial: 'moustache' }, 3)) + cell('beard', svg({ ...base, facial: 'beard' }, 3)) + '</div>';
html += '<h3>Accessories</h3><div class="g">' + accs.map((a) => cell(a, svg({ ...base, accessory: a, accent: a === 'glasses' ? '#1f1f26' : '#c0392b' }, 3))).join('') + '</div>';
html += '<h3>Skins</h3><div class="g">' + SKINS.map((s) => cell(s, svg({ ...base, skin: s }, 3))).join('') + '</div></body></html>';
writeFileSync(process.argv[2] ?? 'sheet.html', html);
