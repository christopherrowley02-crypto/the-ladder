import { Area, ComposedChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts';
import { useChartColors } from '../useChartColors';

export interface EvalGraphProps {
  /** White-POV win% per position (index 0 = start). */
  whiteWin: number[];
  userColor: 'w' | 'b';
  sans: string[];
  /** Currently shown ply (-1 = start). */
  current: number;
  onSelect: (ply: number) => void;
  /** Plies to mark as critical moments. */
  marks?: number[];
  /** Total positions expected (for a progressively filling graph). */
  totalPositions?: number;
}

interface Row {
  i: number;
  you: number | null;
  label: string;
}

/** "Your winning chances" over the game: diverging fill around 50 %, click to jump. */
export function EvalGraph({ whiteWin, userColor, sans, current, onSelect, marks = [], totalPositions }: EvalGraphProps) {
  const c = useChartColors();
  const n = Math.max(totalPositions ?? 0, whiteWin.length);
  const data: Row[] = Array.from({ length: n }, (_, i) => {
    const w = whiteWin[i];
    const ply = i - 1;
    const label = ply < 0 ? 'Start' : `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '.' : '...'} ${sans[ply] ?? ''}`;
    return { i, you: w === undefined ? null : userColor === 'w' ? w : 100 - w, label };
  });
  const gradId = 'evalSplit';
  return (
    <div className="eval-graph" role="img" aria-label="Your winning chances over the game. Use the move list for exact values.">
      <ResponsiveContainer width="100%" height={150}>
        <ComposedChart
          data={data}
          margin={{ top: 8, right: 8, bottom: 0, left: -18 }}
          onClick={(e) => {
            const idx = Number(e?.activeTooltipIndex);
            if (Number.isFinite(idx)) onSelect(idx - 1);
          }}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.pos} stopOpacity={0.45} />
              <stop offset="50%" stopColor={c.pos} stopOpacity={0.08} />
              <stop offset="50%" stopColor={c.neg} stopOpacity={0.08} />
              <stop offset="100%" stopColor={c.neg} stopOpacity={0.45} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={c.grid} vertical={false} strokeDasharray="0" />
          <XAxis dataKey="i" hide />
          <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tick={{ fill: c.axis, fontSize: 11 }} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
          <ReferenceLine y={50} stroke={c.axis} strokeOpacity={0.6} />
          <Area type="monotone" dataKey="you" baseValue={50} stroke={c.pos} strokeWidth={2} fill={`url(#${gradId})`} isAnimationActive={false} connectNulls={false} dot={false} activeDot={{ r: 5, stroke: c.ring, strokeWidth: 2 }} />
          {current >= -1 && <ReferenceLine x={current + 1} stroke={c.text} strokeOpacity={0.5} strokeDasharray="3 3" />}
          {marks.map((ply) => {
            const y = data[ply + 1]?.you;
            return y == null ? null : <ReferenceDot key={ply} x={ply + 1} y={y} r={5} fill={c.critical} stroke={c.ring} strokeWidth={2} />;
          })}
          <Tooltip
            cursor={{ stroke: c.axis, strokeWidth: 1 }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as Row | undefined;
              if (!active || !row || row.you == null) return null;
              return (
                <div className="chart-tip">
                  <div className="chart-tip-title">{row.label}</div>
                  <div>Your chances: {Math.round(row.you)}%</div>
                </div>
              );
            }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
