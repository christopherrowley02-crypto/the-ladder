/** Dev tool: paints every scene variant (+ walkers) into a static HTML page. */
import { writeFileSync } from 'node:fs';
import { buildScene, drawScene, SH, SW, type SceneSpec } from '../../src/ui/pixel/sceneGen';
import { AVATARS, botPortrait } from '../../src/ui/pixel/avatars';
import { ROSTER } from '../../src/bots/roster';
import { spriteUrl } from '../../src/ui/pixel/sprite';
import { walkerPalette, walkerSprite } from '../../src/ui/pixel/walker';
import type { PortraitSpec } from '../../src/ui/pixel/portraitGen';

const you = AVATARS[0]!.portrait;
const opponent = botPortrait(ROSTER[4]!);
let html = '<html><body style="background:#15121c;color:#ddd;font:12px sans-serif;padding:10px"><style>canvas,img{image-rendering:pixelated}</style><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">';
const scene = (label: string, spec: Omit<SceneSpec, 'seed'>) => {
  const px = new Uint8ClampedArray(SW * SH * 4);
  drawScene(buildScene({ seed: 'ladder', ...spec }), 1500, px);
  html += `<div>${label}<br><canvas width="${SW}" height="${SH}" style="width:520px" data-px="${Buffer.from(px).toString('base64')}"></canvas></div>`;
};
for (const time of ['dawn', 'day', 'dusk', 'night'] as const) scene(`valley ${time}`, { kind: 'valley', time, you, opponent });
scene('city', { kind: 'city', time: 'night', you: AVATARS[6]!.portrait, opponent: botPortrait(ROSTER[20]!) });
scene('city duel', { kind: 'city', time: 'night', you, opponent, duel: true });
html += '</div><div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">';
const walker = (p: PortraitSpec) => ([0, 1] as const).map((f) => `<img height="80" src="${spriteUrl(walkerSprite(p, f), walkerPalette(p))}">`).join('');
for (const p of [...AVATARS.map((a) => a.portrait), ...ROSTER.map(botPortrait)]) html += `<div style="background:#3a3346;padding:4px">${walker(p)}</div>`;
html += `</div><script>for(const c of document.querySelectorAll('canvas'))c.getContext('2d').putImageData(new ImageData(Uint8ClampedArray.from(atob(c.dataset.px),x=>x.charCodeAt(0)),${SW},${SH}),0,0)</script></body></html>`;
writeFileSync(process.argv[2] ?? 'scenes.html', html);
