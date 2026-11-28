import { useEffect, useRef } from 'react';

export interface MoveListProps {
  sans: string[];
  /** Ply index currently shown (0-based, -1 = start). */
  current?: number;
  onSelect?: (ply: number) => void;
  /** Optional per-ply annotation glyphs/classes. */
  marks?: Array<{ glyph?: string; cls?: string } | undefined>;
  startsWithBlack?: boolean;
}

export function MoveList({ sans, current, onSelect, marks, startsWithBlack }: MoveListProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current?.querySelector('.mv.current');
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [current, sans.length]);

  const rows: Array<{ no: number; w?: number; b?: number }> = [];
  const offset = startsWithBlack ? 1 : 0;
  for (let i = 0; i < sans.length; i++) {
    const idx = i + offset;
    const no = Math.floor(idx / 2) + 1;
    let row = rows[rows.length - 1];
    if (!row || row.no !== no) {
      row = { no };
      rows.push(row);
    }
    if (idx % 2 === 0) row.w = i;
    else row.b = i;
  }
  const cell = (i: number | undefined) =>
    i === undefined ? (
      <span className="mv empty" />
    ) : (
      <button
        className={`mv${current === i ? ' current' : ''}${marks?.[i]?.cls ? ' ' + marks[i]!.cls : ''}`}
        onClick={() => onSelect?.(i)}
        disabled={!onSelect}
      >
        {sans[i]}
        {marks?.[i]?.glyph && <span className="mv-glyph">{marks[i]!.glyph}</span>}
      </button>
    );
  return (
    <div className="move-list" ref={ref}>
      {rows.map((r) => (
        <div className="mv-row" key={r.no}>
          <span className="mv-no">{r.no}.</span>
          {cell(r.w)}
          {cell(r.b)}
        </div>
      ))}
      {sans.length === 0 && <div className="muted small">No moves yet.</div>}
    </div>
  );
}
