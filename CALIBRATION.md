# Calibration report

Generated 2026-11-29T05:03:33.489Z by `npm run calibrate` (scripts/cal/fit.ts), calibration iteration 5. All ratings are on the **Lichess** scale unless marked; Chess.com equivalents use the ChessGoals table (approximate).

## Method (summary)

1. **Human sample.** Public rated Lichess games (bullet 1+0/2+1, blitz 3+0/5+0, rapid 10+0), usernames stripped, stratified to ≤ 25 games per 100-point rating bin. Every game is analysed with the app’s own STANDARD analysis (150k nodes/position, lite NNUE).
2. **Quality model.** Per category we fit the forward curve E[feature | rating] (linear) and its per-game spread, then *invert* it. The feature with the best resolution is used: **contestedAccuracy**. Resolution per 1000 rating points per σ: contested accuracy 1.17, all-move accuracy 0.80, log mean loss 0.73. "Contested" = moves played while the mover's win% was between 10 and 90; moves in already-decided positions inflate accuracy and blur the signal.
3. **Bot games.** Bots play their neighbours one and two rungs away (colours alternating, untimed, the same code as the app). A subset is analysed exactly like the human games, giving each bot a *quality-implied rating* per category.
4. **Labels.** Per category, quality-implied rating is fitted as a weighted linear function of bot skill; each label is the curve at the bot’s skill plus half of its own residual (its personality’s effect, shrunk for noise). The ± is a 95% interval combining the curve’s uncertainty, the bot’s own estimate and the human model’s floor.
5. **Cross-checks.** Bradley–Terry maximum likelihood over the bot-vs-bot results (50-round bootstrap) shows whether the labels are in the right order and how far apart bots are *from each other*. Bots near Stockfish’s `UCI_Elo` range also play `UCI_LimitStrength` Stockfish (100 ms/move); that column is for sanity only.
6. **Re-tuning.** Bot skills for this iteration were set by inverting the previous iteration’s skill → quality curve so that each bot’s move quality matches humans at its target (see `calibration-data/retune.md`). In iteration 1 the upper half of the ladder played with *better-than-any-human* accuracy (engine-like play with rare blunders), so the skill range was compressed to the human-like part.

## Data

- Human game-sides analysed: 2508 (bullet 804, blitz 900, rapid 804).
- Bot-vs-bot games: 1110; vs Stockfish UCI_Elo: 216; bot games analysed: 408.
- Decisive results: 1074, draws: 36, adjudicated: 788.

## Human quality model

### bullet

n = 767 game-sides, ratings 755–2624, per-game correlation with rating r = 0.33. Curve: E[feature] = 82.78 + 4.45·(rating−1500)/1000; σ = 6.34 + -2.08·x; model floor ±149.

| Bin centre | Game-sides | Implied rating of bin mean |
|---|---|---|
| 850 | 35 | 863 |
| 950 | 39 | 1410 |
| 1050 | 38 | 785 |
| 1150 | 44 | 1423 |
| 1250 | 43 | 985 |
| 1350 | 31 | 1856 |
| 1450 | 52 | 1147 |
| 1550 | 39 | 1274 |
| 1650 | 48 | 1582 |
| 1750 | 56 | 1561 |
| 1850 | 55 | 2040 |
| 1950 | 49 | 2006 |
| 2050 | 50 | 2033 |
| 2150 | 48 | 2031 |
| 2250 | 44 | 2318 |
| 2350 | 48 | 2352 |
| 2450 | 29 | 2642 |
| 2550 | 13 | 2502 |

### blitz

n = 886 game-sides, ratings 753–2651, per-game correlation with rating r = 0.48. Curve: E[feature] = 84.91 + 5.84·(rating−1500)/1000; σ = 5.64 + -2.09·x; model floor ±89.

| Bin centre | Game-sides | Implied rating of bin mean |
|---|---|---|
| 850 | 42 | 819 |
| 950 | 51 | 888 |
| 1050 | 43 | 1370 |
| 1150 | 62 | 945 |
| 1250 | 37 | 1295 |
| 1350 | 50 | 1512 |
| 1450 | 46 | 1499 |
| 1550 | 46 | 1512 |
| 1650 | 49 | 1639 |
| 1750 | 59 | 1711 |
| 1850 | 47 | 1967 |
| 1950 | 54 | 1760 |
| 2050 | 46 | 2203 |
| 2150 | 49 | 2042 |
| 2250 | 43 | 2128 |
| 2350 | 67 | 2310 |
| 2450 | 39 | 2500 |
| 2550 | 47 | 2658 |

### rapid

n = 792 game-sides, ratings 756–2504, per-game correlation with rating r = 0.55. Curve: E[feature] = 84.71 + 7.64·(rating−1500)/1000; σ = 5.45 + -2.74·x; model floor ±115.

| Bin centre | Game-sides | Implied rating of bin mean |
|---|---|---|
| 850 | 36 | 738 |
| 950 | 48 | 696 |
| 1050 | 48 | 1238 |
| 1150 | 33 | 1290 |
| 1250 | 51 | 1473 |
| 1350 | 41 | 1287 |
| 1450 | 63 | 1633 |
| 1550 | 48 | 1466 |
| 1650 | 42 | 1374 |
| 1750 | 44 | 1851 |
| 1850 | 51 | 1919 |
| 1950 | 51 | 1806 |
| 2050 | 49 | 2068 |
| 2150 | 52 | 2088 |
| 2250 | 35 | 2216 |
| 2350 | 42 | 2294 |
| 2450 | 51 | 2524 |

## Label curves

| Category | Q(s) = q0 + q1·s | Between-bot scatter τ | Bots used |
|---|---|---|---|
| bullet | 625 + 5857·s | ±0 | 25 |
| blitz | 417 + 4660·s | ±0 | 26 |
| rapid | 696 + 3564·s | ±0 | 26 |

Personality offsets (pooled over bots of that style, 95% intervals): **move quality** relative to the blitz label curve, and **results** — bot-vs-bot strength relative to a linear fit on skill.

| Style | Bots | Move-quality offset | Results offset (bot-vs-bot Elo) | Reading |
|---|---|---|---|---|
| grinder | 4 | +105 ±158 | +2 ±49 | within noise |
| greedy | 3 | +102 ±249 | +26 ±56 | within noise |
| attacker | 5 | +89 ±172 | -19 ±47 | within noise |
| trapper | 4 | -31 ±212 | -17 ±50 | within noise |
| endgame | 3 | -33 ±186 | +28 ±59 | within noise |
| turtle | 3 | -53 ±224 | +78 ±58 | results only |
| balanced | 1 | -174 ±335 | -134 ±109 | results only |
| wildcard | 3 | -180 ±197 | -48 ±61 | within noise |

No style shows a strength effect in both views. Labels therefore follow the curve.

Rank agreement between blitz labels and bot-vs-bot strength (Spearman): **0.97**.

## Bots

| # | Bot | Style | Skill | Design (CC-style) | Target (Lichess blitz) | Quality-implied blitz | **Blitz label** ±95% | Bullet | Rapid | ≈ Chess.com blitz | Bot-vs-bot (rel.) | SF view | Games |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Pip | greedy | 0.146 | 400 | 1023 | 1062 ±250 (23g) | **1097** ±229 | 1480 | 1217 | 510 | -356 ±135 | 1228 | 45 |
| 2 | Bumble | attacker | 0.156 | 470 | 1070 | 1291 ±179 (45g) | **1144** ±224 | 1539 | 1252 | 577 | -355 ±130 | 1228 | 75 |
| 3 | Dot | turtle | 0.166 | 540 | 1118 | 1050 ±190 (45g) | **1190** ±220 | 1597 | 1288 | 646 | -321 ±134 | 1262 | 94 |
| 4 | Scamp | trapper | 0.176 | 610 | 1167 | 1095 ±253 (22g) | **1237** ±216 | 1656 | 1324 | 718 | -339 ±103 | 1237 | 94 |
| 5 | Captain Clatter (boss) | attacker | 0.185 | 680 | 1212 | 1305 ±234 (23g) | **1279** ±212 | 1709 | 1356 | 783 | -311 ±96 | 1262 | 94 |
| 6 | Mira | greedy | 0.194 | 750 | 1258 | 1233 ±239 (23g) | **1321** ±208 | 1761 | 1388 | 844 | -191 ±90 | 1381 | 98 |
| 7 | Hobb | grinder | 0.204 | 820 | 1304 | 1635 ±215 (22g) | **1367** ±205 | 1820 | 1423 | 911 | -186 ±94 | 1390 | 98 |
| 8 | Juno | wildcard | 0.214 | 890 | 1353 | 1296 ±185 (41g) | **1414** ±202 | 1878 | 1459 | 983 | -189 ±107 | 1387 | 98 |
| 9 | Tock | endgame | 0.223 | 960 | 1399 | 1197 ±251 (21g) | **1456** ±199 | 1931 | 1491 | 1048 | -137 ±109 | 1435 | 98 |
| 10 | Sir Galloway (boss) | trapper | 0.233 | 1030 | 1445 | 1528 ±227 (21g) | **1502** ±197 | 1990 | 1527 | 1117 | -153 ±94 | 1433 | 98 |
| 11 | Wren | attacker | 0.242 | 1100 | 1490 | 1495 ±234 (20g) | **1544** ±195 | 2042 | 1559 | 1182 | -59 ±95 | 1520 | 102 |
| 12 | Pell | turtle | 0.252 | 1170 | 1537 | 1577 ±223 (21g) | **1591** ±193 | 2101 | 1594 | 1252 | 35 ±93 | 1626 | 102 |
| 13 | Quill | trapper | 0.263 | 1255 | 1593 | 1706 ±214 (21g) | **1642** ±191 | 2165 | 1634 | 1331 | 21 ±89 | 1622 | 102 |
| 14 | Marlo | greedy | 0.274 | 1340 | 1648 | 1990 ±187 (23g) | **1693** ±190 | 2230 | 1673 | 1411 | 55 ±84 | 1680 | 98 |
| 15 | The Abbess (boss) | grinder | 0.286 | 1425 | 1703 | 1654 ±160 (47g) | **1749** ±189 | 2300 | 1716 | 1491 | 33 ±82 | 1692 | 102 |
| 16 | Fenn | wildcard | 0.298 | 1510 | 1761 | 1548 ±163 (48g) | **1805** ±189 | 2370 | 1758 | 1579 | 52 ±102 | 1749 | 98 |
| 17 | Ozzie | endgame | 0.309 | 1595 | 1817 | 1986 ±149 (44g) | **1857** ±189 | 2435 | 1797 | 1660 | 204 ±101 | 1936 | 98 |
| 18 | Riva | attacker | 0.320 | 1680 | 1871 | 1921 ±195 (22g) | **1908** ±190 | 2499 | 1837 | 1738 | 175 ±105 | 1920 | 102 |
| 19 | Bram | turtle | 0.331 | 1765 | 1926 | 1963 ±186 (24g) | **1959** ±191 | 2564 | 1876 | 1815 | 270 ±91 | 2061 | 102 |
| 20 | The Castellan (boss) | grinder | 0.343 | 1850 | 1980 | 2167 ±139 (47g) | **2015** ±193 | 2634 | 1919 | 1900 | 257 ±124 | 2085 | 98 |
| 21 | Selene | trapper | 0.354 | 1935 | 2036 | 1984 ±188 (23g) | **2066** ±196 | 2698 | 1958 | 1980 | 219 ±118 | 2095 | 98 |
| 22 | Kestrel | attacker | 0.369 | 2045 | 2109 | 2329 ±166 (23g) | **2136** ±199 | 2786 | 2011 | 2086 | 200 ±103 | 2125 | 102 |
| 23 | The Dowager (boss) | endgame | 0.384 | 2155 | 2181 | 2099 ±141 (47g) | **2206** ±204 | 2874 | 2065 | 2194 | 263 ±98 | 2211 | 98 |
| 24 | Vex | wildcard | 0.398 | 2265 | 2252 | 2126 ±176 (24g) | **2271** ±209 | 2956 | 2115 | 2294 | 221 ±107 | 2218 | 102 |
| 25 | Halden | grinder | 0.413 | 2375 | 2324 | 2491 ±156 (23g) | **2341** ±215 | 3044 | 2168 | 2401 | 319 ±110 | 2349 | 87 |
| 26 | The Monarch (boss) | balanced | 0.429 | 2485 | 2400 | 2242 ±171 (23g) | **2416** ±222 | 3138 | 2225 | 2509 | 271 ±109 | 2300 | 53 |

## Adjacent-rung separation

Two views of the step between consecutive rungs: the label step (human scale, from move quality) and the bot-vs-bot Elo step with its ~95% interval (assuming independence).

| Lower → upper | Label step | Bot-vs-bot Δ | ±95% | Bot-vs-bot verdict |
|---|---|---|---|---|
| Pip → Bumble | +47 | 1 | ±188 | ordered, not significant |
| Bumble → Dot | +46 | 34 | ±187 | ordered, not significant |
| Dot → Scamp | +47 | -18 | ±169 | **inverted** |
| Scamp → Captain Clatter | +42 | 28 | ±141 | ordered, not significant |
| Captain Clatter → Mira | +42 | 120 | ±132 | ordered, not significant |
| Mira → Hobb | +46 | 4 | ±130 | ordered, not significant |
| Hobb → Juno | +47 | -3 | ±143 | **inverted** |
| Juno → Tock | +42 | 53 | ±153 | ordered, not significant |
| Tock → Sir Galloway | +46 | -16 | ±144 | **inverted** |
| Sir Galloway → Wren | +42 | 93 | ±134 | ordered, not significant |
| Wren → Pell | +47 | 94 | ±133 | ordered, not significant |
| Pell → Quill | +51 | -14 | ±128 | **inverted** |
| Quill → Marlo | +51 | 34 | ±122 | ordered, not significant |
| Marlo → The Abbess | +56 | -22 | ±117 | **inverted** |
| The Abbess → Fenn | +56 | 19 | ±131 | ordered, not significant |
| Fenn → Ozzie | +52 | 152 | ±143 | clearly stronger |
| Ozzie → Riva | +51 | -29 | ±146 | **inverted** |
| Riva → Bram | +51 | 95 | ±139 | ordered, not significant |
| Bram → The Castellan | +56 | -12 | ±153 | **inverted** |
| The Castellan → Selene | +51 | -38 | ±171 | **inverted** |
| Selene → Kestrel | +70 | -19 | ±157 | **inverted** |
| Kestrel → The Dowager | +70 | 63 | ±142 | ordered, not significant |
| The Dowager → Vex | +65 | -43 | ±145 | **inverted** |
| Vex → Halden | +70 | 98 | ±153 | ordered, not significant |
| Halden → The Monarch | +75 | -48 | ±155 | **inverted** |

Tier to tier (boss vs previous boss):

- Captain Clatter → Sir Galloway: bot-vs-bot +158 ±134 (clearly stronger).
- Sir Galloway → The Abbess: bot-vs-bot +186 ±124 (clearly stronger).
- The Abbess → The Castellan: bot-vs-bot +224 ±149 (clearly stronger).
- The Castellan → The Dowager: bot-vs-bot +6 ±158 (not significant).
- The Dowager → The Monarch: bot-vs-bot +8 ±146 (not significant).

Summary: 1 of 25 adjacent steps are statistically clear bot-vs-bot, 11 are inverted.

## Discussion and limitations

- **Move quality is a weak per-game signal.** The per-game correlation between contestedAccuracy and rating is bullet r = 0.33, blitz r = 0.48, rapid r = 0.55. One game pins a rating only to within roughly ±1,000 points; the estimate becomes useful over dozens of games. The app therefore leans on results (Glicko-2) early and lets quality contribute as games accumulate, with honest ranges.
- **Bots are not humans.** A bot’s label says its *move quality* matches humans of that rating. Bots separate from *each other* less than the labels suggest (see the step table): against one another, adjacent rungs are only a few Elo apart, tiers clearly so. Whether a human finds rung n+1 harder in exactly the labelled proportion can only be measured with human games against the bots — your own Glicko-2 results do exactly that over time, which is why the rating estimate combines both views.
- **Adjudication.** 788 of 1326 calibration games were adjudicated (a ≥ 7-pawn advantage for 12 plies counts as a win; a dead-level 60-ply stretch after move 60 as a draw). This assumes the leader converts, which slightly flatters stronger bots at the bottom, where real beginners often fail to convert.
- **Coverage.** The human sample starts at Lichess 753. Ratings below that (Chess.com ≈ 300–400) are extrapolated along the fitted line; the bottom rungs' labels are least certain.
- **Stockfish anchor.** `UCI_Elo` is calibrated against computer opponents at long time controls with the full network; here it runs the lite network at 100 ms/move. Its column is for sanity only.
- **Range vs design.** The ladder measures Lichess blitz 1097–2416 (≈ Chess.com 510–2509); the design asked for ≈ Chess.com 400–2485. The bottom rung is 110 points above its target (400) (75 Lichess points, against its ±229 label uncertainty); the top rung is within ~75 points of its target (2485) (17 Lichess points, ±222). The Chess.com table stretches gaps at the low end. Both ends are within their own label uncertainty, so a further iteration would chase noise.
- **Another iteration:** `CAL_ITER=5 npx tsx scripts/cal/retune.ts --from-curve`, then with `CAL_ITER=6`: `scripts/run-sharded.ts scripts/cal/gauntlet.ts 4 --games 30 --anchor 4`, `scripts/run-sharded.ts scripts/cal/analyzeBots.ts 4 --per-bot 24`, `scripts/cal/fit.ts`.
- **Reproduce:** `npx tsx scripts/fetch-human.ts` (then `--crawl <cat>` to fill thin rating bins), then `npm run calibrate`. Every step is resumable. Raw per-game results are in `calibration-data/*.jsonl`.

