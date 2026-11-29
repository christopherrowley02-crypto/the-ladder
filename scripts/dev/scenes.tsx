/** Dev tool: renders every scene variant (+ walkers) to a static HTML page. */
import type React from 'react';
import { readFileSync, writeFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { PixelScene } from '../../src/ui/pixel/Scene';
import { AVATARS, botPortrait } from '../../src/ui/pixel/avatars';
import { ROSTER } from '../../src/bots/roster';
import { PixelSprite } from '../../src/ui/pixel/sprite';
import { walkerPalette, walkerSprite } from '../../src/ui/pixel/walker';

const css = readFileSync('src/ui/styles.css', 'utf8');
const you = AVATARS[0]!.portrait;
const opp = botPortrait(ROSTER[4]!);
const block = (label: string, el: React.ReactElement) => `<div style="margin:0 0 10px"><div>${label}</div><div style="width:520px">${renderToStaticMarkup(el)}</div></div>`;
let html = `<html><head><style>${css}</style></head><body style="background:#15121c;color:#ddd;font:12px sans-serif;padding:10px"><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">`;
for (const t of ['dawn', 'day', 'dusk', 'night'] as const) html += block(`valley ${t}`, <PixelScene kind="valley" time={t} you={you} opponent={opp} />);
html += block('city', <PixelScene kind="city" you={AVATARS[6]!.portrait} opponent={botPortrait(ROSTER[20]!)} />);
html += '</div><div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">';
for (const a of AVATARS) html += `<div style="background:#3a3346;padding:4px">${renderToStaticMarkup(<PixelSprite sprite={walkerSprite(a.portrait, 0)} palette={walkerPalette(a.portrait)} size={72} />)}${renderToStaticMarkup(<PixelSprite sprite={walkerSprite(a.portrait, 1)} palette={walkerPalette(a.portrait)} size={72} />)}</div>`;
for (const b of ROSTER.slice(0, 12)) html += `<div style="background:#3a3346;padding:4px">${renderToStaticMarkup(<PixelSprite sprite={walkerSprite(botPortrait(b), 0)} palette={walkerPalette(botPortrait(b))} size={60} />)}</div>`;
html += '</div></body></html>';
writeFileSync(process.argv[2] ?? 'scenes.html', html);
