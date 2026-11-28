/** Dev probe: play a few bot-vs-bot games and print reason mix, lengths, speed. */
import { Chess } from 'chess.js';
import { createNodeEngine } from '../../src/engine/nodeTransport';
import { decideMove } from '../../src/bots/decide';
import { getBot } from '../../src/bots/roster';
import { initialSkill } from '../../src/bots/params';
import { mulberry32 } from '../../src/core/rng';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const pairs = (process.argv[2] ?? 'pip:bumble,galloway:wren,castellan:selene,halden:monarch').split(',').map((p) => p.split(':') as [string, string]);
const eng = await createNodeEngine();
for (const [w, b] of pairs) {
  for (let g = 0; g < 2; g++) {
    const rng = mulberry32(100 + g);
    await eng.newGame();
    const c = new Chess();
    const moves: string[] = [];
    const reasons: Record<string, number> = {};
    const t0 = Date.now();
    while (moves.length < 300 && !c.isGameOver()) {
      const bot = getBot(c.turn() === 'w' ? (g ? b : w) : g ? w : b);
      const d = await decideMove(eng, { personality: bot.personality, skill: initialSkill(bot.designRating) }, { startFen: START, moves, clockMs: null, baseMs: 0 }, rng);
      const key = d.reason.replace(/ \(.*\)/, '');
      reasons[`${bot.id}:${key}`] = (reasons[`${bot.id}:${key}`] ?? 0) + 1;
      c.move({ from: d.uci.slice(0, 2), to: d.uci.slice(2, 4), promotion: d.uci[4] });
      moves.push(d.uci);
    }
    const res = c.isCheckmate() ? (c.turn() === 'w' ? '0-1' : '1-0') : '½';
    console.log(`${g ? b : w} vs ${g ? w : b}: ${res} in ${moves.length} plies, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    console.log('  ', JSON.stringify(reasons));
    if (g === 0) console.log('  ', c.history().slice(0, 30).join(' '));
  }
}
eng.terminate();
process.exit(0);
