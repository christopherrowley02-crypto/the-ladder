import { loadHumanSides } from '../cal/fitHuman';
const sides = loadHumanSides();
for (const cat of ['bullet', 'blitz', 'rapid'] as const) {
  const d = sides.filter((s) => s.cat === cat);
  console.log(`\n${cat} (n=${d.length})  bin: n  meanAcc  medianAcc  meanLoss  blunders/move  moves`);
  for (let c = 800; c < 2700; c += 200) {
    const b = d.filter((s) => s.rating >= c && s.rating < c + 200);
    if (b.length < 5) continue;
    const m = (f: (s: (typeof b)[number]) => number) => b.reduce((a, s) => a + f(s), 0) / b.length;
    const accs = b.map((s) => s.accuracy).sort((x, y) => x - y);
    console.log(`  ${c}-${c + 199}: ${String(b.length).padStart(3)}  ${m((s) => s.accuracy).toFixed(1)}  ${accs[Math.floor(accs.length / 2)]!.toFixed(1)}  ${m((s) => s.meanLoss).toFixed(2)}  ${m((s) => s.blunderRate).toFixed(3)}  ${m((s) => s.n).toFixed(0)}`);
  }
}
