import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts';
import { useChartColors } from '../useChartColors';
import { formatClock } from '../../game/clock';

export interface TimeChartProps {
  points: Array<{ ply: number; san: string; seconds: number; clockMs: number | null; error: boolean }>;
  medianSec: number;
  onSelect?: (ply: number) => void;
}

/** Seconds spent on each of your moves; mistakes highlighted (legend + tooltip label, not colour alone). */
export function TimeChart({ points, medianSec, onSelect }: TimeChartProps) {
  const c = useChartColors();
  const data = points.map((p) => ({ ...p, x: `${Math.floor(p.ply / 2) + 1}` }));
  return (
    <div>
      <div className="chart-legend" aria-hidden>
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: c.pos }} /> Your move
        </span>
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: c.critical }} /> Mistake or worse
        </span>
        <span className="legend-item">
          <span className="legend-line" style={{ borderColor: c.axis }} /> Your median ({medianSec.toFixed(1)} s)
        </span>
      </div>
      <ResponsiveContainer width="100%" height={150}>
        <BarChart
          data={data}
          margin={{ top: 6, right: 8, bottom: 0, left: -18 }}
          barCategoryGap={2}
          onClick={(e) => {
            const idx = Number(e?.activeTooltipIndex);
            const p = Number.isFinite(idx) ? data[idx] : undefined;
            if (p) onSelect?.(p.ply);
          }}
        >
          <CartesianGrid stroke={c.grid} vertical={false} />
          <XAxis dataKey="x" tick={{ fill: c.axis, fontSize: 10 }} interval="preserveStartEnd" axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: c.axis, fontSize: 11 }} tickFormatter={(v) => `${v}s`} axisLine={false} tickLine={false} />
          <ReferenceLine y={medianSec} stroke={c.axis} strokeDasharray="4 3" />
          <Bar dataKey="seconds" radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {data.map((p) => (
              <Cell key={p.ply} fill={p.error ? c.critical : c.pos} />
            ))}
          </Bar>
          <Tooltip
            cursor={{ fill: c.grid, fillOpacity: 0.4 }}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
              if (!active || !p) return null;
              return (
                <div className="chart-tip">
                  <div className="chart-tip-title">
                    {p.x}. {p.san}
                    {p.error ? ' — mistake or worse' : ''}
                  </div>
                  <div>{p.seconds.toFixed(1)} s spent</div>
                  {p.clockMs !== null && <div>Clock after: {formatClock(p.clockMs)}</div>}
                </div>
              );
            }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
