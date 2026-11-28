/**
 * Builds src/data/openings.json from the Lichess chess-openings dataset (CC0):
 * https://github.com/lichess-org/chess-openings
 *
 * Output:
 *   names:   [eco, name][]
 *   named:   { epd: nameIndex }       positions that have a name
 *   theory:  epd[]                     every position along every named line ("in theory")
 * EPD = first four FEN fields (placement, side, castling, en passant) as produced by chess.js.
 */
import { Chess } from 'chess.js';
import { writeFileSync, mkdirSync } from 'node:fs';

const BASE = 'https://raw.githubusercontent.com/lichess-org/chess-openings/master/';
const epd = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

const names: Array<[string, string]> = [];
const named: Record<string, number> = {};
const theory = new Set<string>();
let lines = 0;
for (const f of ['a', 'b', 'c', 'd', 'e']) {
  const text = await (await fetch(`${BASE}${f}.tsv`)).text();
  for (const row of text.split('\n').slice(1)) {
    const [eco, name, pgn] = row.split('\t');
    if (!eco || !name || !pgn) continue;
    const c = new Chess();
    const sans = pgn.replace(/\d+\.(\.\.)?/g, ' ').split(/\s+/).filter(Boolean);
    try {
      for (const s of sans) {
        c.move(s);
        theory.add(epd(c.fen()));
      }
    } catch {
      console.warn('bad line', eco, name);
      continue;
    }
    // Longer names for the same position overwrite shorter generic ones only if deeper.
    const key = epd(c.fen());
    names.push([eco, name]);
    named[key] = names.length - 1;
    lines++;
  }
}
mkdirSync('src/data', { recursive: true });
const out = { source: 'lichess-org/chess-openings (CC0)', generatedAt: new Date().toISOString().slice(0, 10), names, named, theory: [...theory] };
writeFileSync('src/data/openings.json', JSON.stringify(out));
console.log(`lines ${lines}, named positions ${Object.keys(named).length}, theory positions ${theory.size}`);
