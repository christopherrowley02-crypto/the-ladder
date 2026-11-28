import { useEffect, useState } from 'react';

export interface ChartColors {
  pos: string;
  neg: string;
  grid: string;
  axis: string;
  critical: string;
  ring: string;
  series2: string;
  text: string;
  surface: string;
}

function read(): ChartColors {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string, d: string) => cs.getPropertyValue(n).trim() || d;
  return {
    pos: v('--chart-pos', '#338ced'),
    neg: v('--chart-neg', '#eb6263'),
    grid: v('--chart-grid', '#2a313b'),
    axis: v('--chart-axis', '#95a0ad'),
    critical: v('--chart-critical', '#dc3c3d'),
    ring: v('--bg-elev', '#171b21'),
    series2: v('--chart-series-2', '#e76624'),
    text: v('--text', '#e8ecf1'),
    surface: v('--bg-elev', '#171b21'),
  };
}

/** Resolved chart colours (SVG attributes can't reliably use CSS variables). */
export function useChartColors(): ChartColors {
  const [c, setC] = useState<ChartColors>(read);
  useEffect(() => {
    const obs = new MutationObserver(() => setC(read()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return c;
}
