import { useMemo, useState, type CSSProperties } from 'react';
import { Chessboard, defaultPieces, type PieceRenderObject } from 'react-chessboard';
import { Chess, type Square } from 'chess.js';
import type { Color } from '../../game/clock';
import { boardTheme, useSettings } from '../settings';
import { boardPattern } from '../pixel/art';
import { pixelPieces } from '../pixel/pieces';
import { getAvatar } from '../pixel/avatars';

export interface BoardArrow {
  from: string;
  to: string;
  color: string;
}

export interface BoardProps {
  fen: string;
  orientation: 'white' | 'black';
  /** Which color the user controls (null = view only). */
  userColor: Color | null;
  /** True when it is the user's turn and moves are accepted. */
  canMove: boolean;
  onMove?: (from: string, to: string, promotion?: string) => boolean;
  /** Premove support while the opponent is thinking. */
  premove?: { from: string; to: string } | null;
  onPremove?: (p: { from: string; to: string; promotion?: string } | null) => void;
  lastMove?: { from: string; to: string } | null;
  arrows?: BoardArrow[];
  highlight?: Record<string, CSSProperties>;
  /** Which side is "yours" for colouring pixel pieces (defaults to userColor, else White). */
  ownColor?: Color;
}

const GLYPHS: Record<string, string> = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };

function glyphPieces(): PieceRenderObject {
  const out: PieceRenderObject = {};
  for (const c of ['w', 'b'] as const)
    for (const [k, g] of Object.entries(GLYPHS)) {
      out[`${c}${k}`] = () => (
        <svg viewBox="0 0 45 45" width="100%" height="100%">
          <text
            x="22.5"
            y="36"
            fontSize="38"
            textAnchor="middle"
            fill={c === 'w' ? '#fafafa' : '#1b1b1b'}
            stroke={c === 'w' ? '#1b1b1b' : '#e6e6e6'}
            strokeWidth="1.2"
            style={{ paintOrder: 'stroke' }}
          >
            {g}
          </text>
        </svg>
      );
    }
  return out;
}

const PIECE_SETS: Record<string, PieceRenderObject> = { classic: defaultPieces, glyph: glyphPieces() };
export const PIECE_SET_NAMES: Record<string, string> = { pixel: 'Pixel (your colours)', classic: 'Classic', glyph: 'Glyph' };

/** Destinations for premoves: pseudo-legal moves with the turn flipped to the user. */
function premoveTargets(fen: string, from: string, color: Color): string[] {
  const parts = fen.split(' ');
  parts[1] = color;
  parts[3] = '-';
  try {
    const c = new Chess(parts.join(' '), { skipValidation: true });
    return c.moves({ square: from as Square, verbose: true }).map((m) => m.to);
  } catch {
    return [];
  }
}

export function Board(props: BoardProps) {
  const { settings } = useSettings();
  const theme = boardTheme(settings.boardTheme);
  const pieceSet = useMemo(
    () => (settings.pieceSet === 'pixel' ? pixelPieces(getAvatar(settings.avatarId), props.ownColor ?? props.userColor ?? 'w', theme.id === 'neon') : (PIECE_SETS[settings.pieceSet] ?? defaultPieces)),
    [settings.pieceSet, settings.avatarId, props.ownColor, props.userColor, theme.id],
  );
  const texture = useMemo(() => boardPattern(theme.pattern, theme.id), [theme.pattern, theme.id]);
  const sq = (bg: string): CSSProperties => (texture ? { backgroundColor: bg, backgroundImage: texture, backgroundSize: '100% 100%', imageRendering: 'pixelated' } : { backgroundColor: bg });
  const [selected, setSelected] = useState<string | null>(null);
  const [promo, setPromo] = useState<{ from: string; to: string; premove: boolean } | null>(null);

  const chess = useMemo(() => new Chess(props.fen), [props.fen]);
  const turn = chess.turn();
  const premoveMode = !props.canMove && props.userColor !== null && turn !== props.userColor && !!props.onPremove && settings.premoves;

  const targets = useMemo(() => {
    if (!selected) return [] as string[];
    if (props.canMove) return chess.moves({ square: selected as Square, verbose: true }).map((m) => m.to);
    if (premoveMode && props.userColor) return premoveTargets(props.fen, selected, props.userColor);
    return [];
  }, [selected, chess, props.canMove, premoveMode, props.fen, props.userColor]);

  const isOwnPiece = (sq: string) => {
    const p = chess.get(sq as Square);
    return !!p && p.color === props.userColor;
  };

  const isPromotion = (from: string, to: string) => {
    const p = chess.get(from as Square);
    return !!p && p.type === 'p' && (to[1] === '8' || to[1] === '1');
  };

  const attempt = (from: string, to: string): boolean => {
    if (props.canMove) {
      const legal = chess.moves({ square: from as Square, verbose: true }).some((m) => m.to === to);
      if (!legal) return false;
      if (isPromotion(from, to)) {
        if (settings.autoQueen) return props.onMove?.(from, to, 'q') ?? false;
        setPromo({ from, to, premove: false });
        return true;
      }
      return props.onMove?.(from, to) ?? false;
    }
    if (premoveMode) {
      if (!premoveTargets(props.fen, from, props.userColor!).includes(to)) return false;
      if (isPromotion(from, to)) props.onPremove?.({ from, to, promotion: 'q' });
      else props.onPremove?.({ from, to });
      return true;
    }
    return false;
  };

  const onSquareClick = ({ square }: { square: string }) => {
    if (selected && selected !== square && targets.includes(square)) {
      attempt(selected, square);
      setSelected(null);
      return;
    }
    if (props.premove && premoveMode) props.onPremove?.(null);
    if ((props.canMove || premoveMode) && isOwnPiece(square) && selected !== square) setSelected(square);
    else setSelected(null);
  };

  const squareStyles: Record<string, CSSProperties> = {};
  const mark = (sq: string, s: CSSProperties) => (squareStyles[sq] = { ...squareStyles[sq], ...s });
  if (props.lastMove) {
    mark(props.lastMove.from, { background: 'rgba(255, 214, 10, 0.32)' });
    mark(props.lastMove.to, { background: 'rgba(255, 214, 10, 0.42)' });
  }
  if (chess.inCheck()) {
    const k = chess.findPiece({ type: 'k', color: turn })[0];
    if (k) mark(k, { background: 'radial-gradient(circle, rgba(255,60,60,0.95) 0%, rgba(255,60,60,0.45) 45%, transparent 75%)' });
  }
  if (props.premove) {
    mark(props.premove.from, { background: 'rgba(80, 140, 255, 0.45)' });
    mark(props.premove.to, { background: 'rgba(80, 140, 255, 0.6)' });
  }
  if (selected) mark(selected, { background: 'rgba(120, 200, 120, 0.5)' });
  if (settings.showLegalMoves)
    for (const t of targets) {
      const occupied = !!chess.get(t as Square);
      mark(t, {
        background: occupied
          ? 'radial-gradient(circle, transparent 58%, rgba(20,20,20,0.35) 60%)'
          : 'radial-gradient(circle, rgba(20,20,20,0.32) 22%, transparent 24%)',
        cursor: 'pointer',
      });
    }
  for (const [sq, s] of Object.entries(props.highlight ?? {})) mark(sq, s);

  const promoColor = props.userColor ?? 'w';

  return (
    <div className={`board-wrap board-${theme.id}`} style={{ borderColor: theme.frame, background: theme.frame }}>
      <Chessboard
        options={{
          id: 'main-board',
          position: props.fen,
          boardOrientation: props.orientation,
          pieces: pieceSet,
          lightSquareStyle: sq(theme.light),
          darkSquareStyle: sq(theme.dark),
          squareStyles,
          animationDurationInMs: 160,
          allowDrawingArrows: true,
          arrows: (props.arrows ?? []).map((a) => ({ startSquare: a.from, endSquare: a.to, color: a.color })),
          canDragPiece: ({ piece }) => (props.canMove || premoveMode) && piece.pieceType[0] === props.userColor,
          onPieceDrop: ({ sourceSquare, targetSquare }) => {
            setSelected(null);
            if (!targetSquare || sourceSquare === targetSquare) return false;
            return attempt(sourceSquare, targetSquare);
          },
          onPieceDrag: ({ square }) => {
            if (square && (props.canMove || premoveMode)) setSelected(square);
          },
          onSquareClick,
          onSquareRightClick: () => {
            setSelected(null);
            props.onPremove?.(null);
          },
        }}
      />
      {promo && (
        <div className="promo-overlay" role="dialog" aria-label="Choose promotion piece">
          {(['q', 'r', 'b', 'n'] as const).map((p) => {
            const Render = pieceSet[`${promoColor}${p.toUpperCase()}`];
            return (
              <button
                key={p}
                className="promo-btn"
                aria-label={{ q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[p]}
                onClick={() => {
                  props.onMove?.(promo.from, promo.to, p);
                  setPromo(null);
                }}
              >
                {Render ? Render() : p}
              </button>
            );
          })}
          <button className="promo-cancel" onClick={() => setPromo(null)}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
