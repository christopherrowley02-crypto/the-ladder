# Calibration report

Generated 2026-11-29T02:26:15.654Z by `npm run calibrate` (scripts/cal/fit.ts), calibration iteration 3. All ratings are on the **Lichess** scale unless marked; Chess.com equivalents use the ChessGoals table (approximate).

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
- Decisive results: 1080, draws: 30, adjudicated: 784.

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
| bullet | 813 + 5159·s | ±0 | 25 |
| blitz | 550 + 4216·s | ±47 | 26 |
| rapid | 808 + 3186·s | ±0 | 26 |

Personality offsets (pooled over bots of that style, 95% intervals): **move quality** relative to the blitz label curve, and **results** — bot-vs-bot strength relative to a linear fit on skill.

| Style | Bots | Move-quality offset | Results offset (bot-vs-bot Elo) | Reading |
|---|---|---|---|---|
| attacker | 5 | +207 ±170 | -22 ±51 | style, not strength |
| greedy | 3 | +71 ±264 | -6 ±67 | within noise |
| turtle | 3 | +60 ±221 | +25 ±64 | within noise |
| grinder | 4 | +30 ±171 | +37 ±49 | within noise |
| trapper | 4 | -33 ±220 | -21 ±49 | within noise |
| endgame | 3 | -64 ±194 | +43 ±66 | within noise |
| balanced | 1 | -119 ±347 | -113 ±115 | within noise |
| wildcard | 3 | -315 ±212 | -13 ±59 | style, not strength |

No style shows a strength effect in both views. attacker and wildcard differ only in *move quality* (their characteristic choices cost or save small amounts of evaluation) while scoring in line with their neighbours, so it is a style effect. Labels therefore follow the curve.

Rank agreement between blitz labels and bot-vs-bot strength (Spearman): **0.99**.

## Bots

| # | Bot | Style | Skill | Design (CC-style) | Target (Lichess blitz) | Quality-implied blitz | **Blitz label** ±95% | Bullet | Rapid | ≈ Chess.com blitz | Bot-vs-bot (rel.) | SF view | Games |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Pip | greedy | 0.122 | 400 | 1023 | 1181 ±257 (20g) | **1065** ±260 | 1442 | 1197 | 463 | -629 ±155 | 961 | 45 |
| 2 | Bumble | attacker | 0.131 | 470 | 1070 | 1006 ±197 (42g) | **1103** ±255 | 1489 | 1226 | 519 | -582 ±135 | 1007 | 75 |
| 3 | Dot | turtle | 0.141 | 540 | 1118 | 1192 ±185 (44g) | **1145** ±250 | 1540 | 1257 | 579 | -454 ±119 | 1134 | 94 |
| 4 | Scamp | trapper | 0.152 | 610 | 1167 | 1268 ±241 (22g) | **1191** ±245 | 1597 | 1292 | 648 | -422 ±117 | 1162 | 94 |
| 5 | Captain Clatter (boss) | attacker | 0.161 | 680 | 1212 | 1314 ±237 (22g) | **1229** ±240 | 1643 | 1321 | 706 | -406 ±116 | 1177 | 94 |
| 6 | Mira | greedy | 0.170 | 750 | 1258 | 1317 ±237 (22g) | **1267** ±236 | 1690 | 1350 | 765 | -304 ±137 | 1266 | 98 |
| 7 | Hobb | grinder | 0.180 | 820 | 1304 | 1205 ±250 (21g) | **1309** ±232 | 1741 | 1382 | 827 | -202 ±101 | 1346 | 98 |
| 8 | Juno | wildcard | 0.190 | 890 | 1353 | 993 ±195 (44g) | **1351** ±229 | 1793 | 1414 | 887 | -128 ±96 | 1410 | 98 |
| 9 | Tock | endgame | 0.200 | 960 | 1399 | 978 ±273 (20g) | **1394** ±225 | 1845 | 1445 | 952 | -116 ±109 | 1426 | 98 |
| 10 | Sir Galloway (boss) | trapper | 0.209 | 1030 | 1445 | 1740 ±221 (19g) | **1432** ±223 | 1891 | 1474 | 1011 | -183 ±102 | 1379 | 98 |
| 11 | Wren | attacker | 0.219 | 1100 | 1490 | 1707 ±218 (20g) | **1474** ±220 | 1943 | 1506 | 1075 | -146 ±95 | 1446 | 102 |
| 12 | Pell | turtle | 0.229 | 1170 | 1537 | 1620 ±212 (23g) | **1516** ±218 | 1994 | 1538 | 1137 | -69 ±94 | 1524 | 102 |
| 13 | Quill | trapper | 0.240 | 1255 | 1593 | 1415 ±222 (24g) | **1562** ±216 | 2051 | 1573 | 1210 | -67 ±80 | 1535 | 102 |
| 14 | Marlo | greedy | 0.252 | 1340 | 1648 | 1670 ±212 (22g) | **1613** ±215 | 2113 | 1611 | 1288 | 33 ±89 | 1643 | 98 |
| 15 | The Abbess (boss) | grinder | 0.263 | 1425 | 1703 | 1669 ±163 (44g) | **1659** ±214 | 2170 | 1646 | 1357 | 55 ±79 | 1684 | 102 |
| 16 | Fenn | wildcard | 0.275 | 1510 | 1761 | 1284 ±178 (46g) | **1710** ±214 | 2231 | 1684 | 1436 | 8 ±101 | 1674 | 98 |
| 17 | Ozzie | endgame | 0.287 | 1595 | 1817 | 1756 ±157 (46g) | **1760** ±215 | 2293 | 1723 | 1508 | 149 ±114 | 1803 | 98 |
| 18 | Riva | attacker | 0.298 | 1680 | 1871 | 2135 ±181 (22g) | **1807** ±216 | 2350 | 1758 | 1581 | 215 ±112 | 1879 | 102 |
| 19 | Bram | turtle | 0.309 | 1765 | 1926 | 1891 ±191 (24g) | **1853** ±217 | 2407 | 1793 | 1654 | 325 ±128 | 2018 | 102 |
| 20 | The Castellan (boss) | grinder | 0.321 | 1850 | 1980 | 2070 ±143 (46g) | **1904** ±220 | 2469 | 1831 | 1732 | 373 ±114 | 2103 | 98 |
| 21 | Selene | trapper | 0.332 | 1935 | 2036 | 1606 ±217 (22g) | **1950** ±223 | 2526 | 1866 | 1800 | 306 ±101 | 2083 | 98 |
| 22 | Kestrel | attacker | 0.347 | 2045 | 2109 | 2371 ±163 (23g) | **2013** ±227 | 2603 | 1914 | 1897 | 405 ±130 | 2196 | 102 |
| 23 | The Dowager (boss) | endgame | 0.362 | 2155 | 2181 | 2060 ±144 (46g) | **2077** ±233 | 2680 | 1961 | 1996 | 454 ±119 | 2244 | 98 |
| 24 | Vex | wildcard | 0.377 | 2265 | 2252 | 1994 ±190 (22g) | **2140** ±239 | 2758 | 2009 | 2092 | 389 ±112 | 2199 | 102 |
| 25 | Halden | grinder | 0.392 | 2375 | 2324 | 2108 ±186 (21g) | **2203** ±246 | 2835 | 2057 | 2189 | 513 ±116 | 2351 | 87 |
| 26 | The Monarch (boss) | balanced | 0.408 | 2485 | 2400 | 2151 ±177 (23g) | **2271** ±254 | 2918 | 2108 | 2294 | 485 ±115 | 2344 | 53 |

## Adjacent-rung separation

Two views of the step between consecutive rungs: the label step (human scale, from move quality) and the bot-vs-bot Elo step with its ~95% interval (assuming independence).

| Lower → upper | Label step | Bot-vs-bot Δ | ±95% | Bot-vs-bot verdict |
|---|---|---|---|---|
| Pip → Bumble | +38 | 47 | ±206 | ordered, not significant |
| Bumble → Dot | +42 | 128 | ±180 | ordered, not significant |
| Dot → Scamp | +46 | 31 | ±167 | ordered, not significant |
| Scamp → Captain Clatter | +38 | 16 | ±164 | ordered, not significant |
| Captain Clatter → Mira | +38 | 102 | ±179 | ordered, not significant |
| Mira → Hobb | +42 | 103 | ±171 | ordered, not significant |
| Hobb → Juno | +42 | 74 | ±139 | ordered, not significant |
| Juno → Tock | +43 | 12 | ±145 | ordered, not significant |
| Tock → Sir Galloway | +38 | -67 | ±149 | **inverted** |
| Sir Galloway → Wren | +42 | 37 | ±140 | ordered, not significant |
| Wren → Pell | +42 | 77 | ±134 | ordered, not significant |
| Pell → Quill | +46 | 2 | ±124 | ordered, not significant |
| Quill → Marlo | +51 | 100 | ±120 | ordered, not significant |
| Marlo → The Abbess | +46 | 22 | ±119 | ordered, not significant |
| The Abbess → Fenn | +51 | -47 | ±128 | **inverted** |
| Fenn → Ozzie | +50 | 142 | ±152 | ordered, not significant |
| Ozzie → Riva | +47 | 65 | ±159 | ordered, not significant |
| Riva → Bram | +46 | 110 | ±170 | ordered, not significant |
| Bram → The Castellan | +51 | 48 | ±171 | ordered, not significant |
| The Castellan → Selene | +46 | -67 | ±152 | **inverted** |
| Selene → Kestrel | +63 | 98 | ±165 | ordered, not significant |
| Kestrel → The Dowager | +64 | 49 | ±177 | ordered, not significant |
| The Dowager → Vex | +63 | -65 | ±164 | **inverted** |
| Vex → Halden | +63 | 125 | ±161 | ordered, not significant |
| Halden → The Monarch | +68 | -29 | ±163 | **inverted** |

Tier to tier (boss vs previous boss):

- Captain Clatter → Sir Galloway: bot-vs-bot +223 ±155 (clearly stronger).
- Sir Galloway → The Abbess: bot-vs-bot +238 ±129 (clearly stronger).
- The Abbess → The Castellan: bot-vs-bot +319 ±138 (clearly stronger).
- The Castellan → The Dowager: bot-vs-bot +80 ±165 (not significant).
- The Dowager → The Monarch: bot-vs-bot +31 ±166 (not significant).

Summary: 0 of 25 adjacent steps are statistically clear bot-vs-bot, 5 are inverted.

## Discussion and limitations

- **Move quality is a weak per-game signal.** The per-game correlation between contestedAccuracy and rating is bullet r = 0.33, blitz r = 0.48, rapid r = 0.55. One game pins a rating only to within roughly ±1,000 points; the estimate becomes useful over dozens of games. The app therefore leans on results (Glicko-2) early and lets quality contribute as games accumulate, with honest ranges.
- **Bots are not humans.** A bot’s label says its *move quality* matches humans of that rating. Bots separate from *each other* less than the labels suggest (see the step table): against one another, adjacent rungs are only a few Elo apart, tiers clearly so. Whether a human finds rung n+1 harder in exactly the labelled proportion can only be measured with human games against the bots — your own Glicko-2 results do exactly that over time, which is why the rating estimate combines both views.
- **Adjudication.** 784 of 1326 calibration games were adjudicated (a ≥ 7-pawn advantage for 12 plies counts as a win; a dead-level 60-ply stretch after move 60 as a draw). This assumes the leader converts, which slightly flatters stronger bots at the bottom, where real beginners often fail to convert.
- **Coverage.** The human sample starts at Lichess 753. Ratings below that (Chess.com ≈ 300–400) are extrapolated along the fitted line; the bottom rungs' labels are least certain.
- **Stockfish anchor.** `UCI_Elo` is calibrated against computer opponents at long time controls with the full network; here it runs the lite network at 100 ms/move. Its column is for sanity only.
- **Range vs design.** The ladder measures Lichess blitz 1065–2271 (≈ Chess.com 463–2294); the design asked for ≈ Chess.com 400–2500. The top is 129 points below target (within its ±254 interval). Another iteration re-derives skills from this curve (see below).
- **Another iteration:** `CAL_ITER=3 npx tsx scripts/cal/retune.ts --from-curve`, then with `CAL_ITER=4`: `scripts/run-sharded.ts scripts/cal/gauntlet.ts 4 --games 30 --anchor 4`, `scripts/run-sharded.ts scripts/cal/analyzeBots.ts 4 --per-bot 24`, `scripts/cal/fit.ts`.
- **Reproduce:** `npx tsx scripts/fetch-human.ts` (then `--crawl <cat>` to fill thin rating bins), then `npm run calibrate`. Every step is resumable. Raw per-game results are in `calibration-data/*.jsonl`.

