import type { RatedCategory } from '../core/timeControl';

/**
 * Lichess ↔ Chess.com rating conversion.
 *
 * Source: ChessGoals.com "Rating Comparison" (page updated July 2026; ~20k active
 * players, rank-matched between sites, RD < 150). Rows are keyed by Chess.com blitz;
 * each row gives the equivalent rating in the other pools. The page reports a
 * ±1σ spread of roughly ±70 (Lichess blitz) to ±135 (Chess.com bullet), so every
 * conversion is approximate. Outside the table (Chess.com blitz < 500) we extrapolate
 * linearly from the first rows and flag the result.
 *
 * Columns: [CC blitz, CC bullet, CC rapid, LI blitz, LI bullet, LI rapid]
 */
const TABLE: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
  [500, 550, 815, 1090, 1060, 1290],
  [600, 615, 905, 1160, 1120, 1360],
  [700, 685, 995, 1225, 1180, 1425],
  [800, 760, 1085, 1290, 1240, 1490],
  [900, 840, 1170, 1360, 1305, 1555],
  [1000, 920, 1255, 1425, 1375, 1615],
  [1100, 1010, 1340, 1490, 1445, 1680],
  [1150, 1055, 1380, 1525, 1480, 1710],
  [1200, 1100, 1420, 1555, 1515, 1740],
  [1250, 1145, 1460, 1590, 1550, 1765],
  [1300, 1195, 1500, 1620, 1585, 1795],
  [1350, 1240, 1540, 1655, 1625, 1825],
  [1400, 1290, 1580, 1685, 1660, 1850],
  [1450, 1340, 1620, 1720, 1700, 1880],
  [1500, 1385, 1655, 1755, 1735, 1905],
  [1550, 1435, 1690, 1785, 1775, 1935],
  [1600, 1485, 1730, 1820, 1815, 1960],
  [1650, 1540, 1765, 1850, 1855, 1990],
  [1700, 1590, 1800, 1885, 1890, 2015],
  [1750, 1640, 1835, 1915, 1930, 2040],
  [1800, 1690, 1870, 1950, 1970, 2065],
  [1850, 1745, 1900, 1980, 2010, 2090],
  [1900, 1795, 1935, 2015, 2050, 2115],
  [1950, 1850, 1965, 2045, 2095, 2140],
  [2000, 1900, 1995, 2080, 2135, 2165],
  [2100, 2005, 2055, 2145, 2215, 2215],
  [2200, 2110, 2110, 2210, 2300, 2260],
  [2300, 2215, 2165, 2275, 2380, 2310],
  [2400, 2320, 2215, 2340, 2465, 2355],
  [2500, 2425, 2260, 2410, 2550, 2400],
  [2600, 2530, 2300, 2475, 2635, 2445],
  [2700, 2630, 2340, 2540, 2715, 2490],
  [2800, 2725, 2375, 2610, 2800, 2530],
  [2900, 2825, 2405, 2675, 2885, 2575],
  [3000, 2915, 2430, 2745, 2970, 2615],
];

export const CONVERSION_SOURCE = 'ChessGoals.com rating comparison (July 2026), rank-matched, ~20k players';
export const CONVERSION_SIGMA: Record<RatedCategory, { lichess: number; chesscom: number }> = {
  bullet: { lichess: 115, chesscom: 135 },
  blitz: { lichess: 70, chesscom: 70 },
  rapid: { lichess: 90, chesscom: 115 },
};

const COL: Record<RatedCategory, { cc: number; li: number }> = {
  blitz: { cc: 0, li: 3 },
  bullet: { cc: 1, li: 4 },
  rapid: { cc: 2, li: 5 },
};

export interface Converted {
  rating: number;
  extrapolated: boolean;
}

type Row = readonly number[];
const at = (row: Row, i: number): number => row[i]!;

function interp(x: number, from: number, to: number): Converted {
  const rows = TABLE;
  const first = rows[0]!;
  const last = rows[rows.length - 1]!;
  if (x <= at(first, from)) {
    const second = rows[2]!; // slope over the first 200 points for stability
    const slope = (at(second, to) - at(first, to)) / (at(second, from) - at(first, from));
    return { rating: at(first, to) + (x - at(first, from)) * slope, extrapolated: x < at(first, from) };
  }
  if (x >= at(last, from)) {
    const prev = rows[rows.length - 3]!;
    const slope = (at(last, to) - at(prev, to)) / (at(last, from) - at(prev, from));
    return { rating: at(last, to) + (x - at(last, from)) * slope, extrapolated: x > at(last, from) };
  }
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1]!;
    const b = rows[i]!;
    if (x <= at(b, from)) {
      const t = (x - at(a, from)) / (at(b, from) - at(a, from));
      return { rating: at(a, to) + t * (at(b, to) - at(a, to)), extrapolated: false };
    }
  }
  return { rating: x, extrapolated: true };
}

export function lichessToChesscom(rating: number, cat: RatedCategory): Converted {
  return interp(rating, COL[cat].li, COL[cat].cc);
}

export function ccToLichess(rating: number, cat: RatedCategory): Converted {
  return interp(rating, COL[cat].cc, COL[cat].li);
}
