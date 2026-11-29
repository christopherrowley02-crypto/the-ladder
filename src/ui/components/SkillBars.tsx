import { SKILL_INFO, SKILL_NORMS, type SkillReport, type SkillScore } from '../../profile/skills';

function rawText(s: SkillScore): string {
  if (s.raw === null) return '';
  switch (s.id) {
    case 'opening':
    case 'middlegame':
    case 'endgame':
      return `${Math.round(s.raw)}% accuracy`;
    case 'calcSpeed':
      return `${Math.round(s.raw)}% accuracy on quick moves`;
    case 'openingDepth':
      return `${s.raw.toFixed(1)} book moves a game`;
    case 'conversion':
      return `${Math.round(100 * s.raw)}% of ${s.n} game${s.n === 1 ? '' : 's'}`;
    case 'defense':
      return `${Math.round(s.raw)}% accuracy when worse`;
    case 'safety':
      return `${(100 * (1 - s.raw)).toFixed(1)}% big errors`;
    case 'clock':
      return `${Math.round(s.raw)}% accuracy in time trouble`;
    default:
      return `found ${Math.round(100 * s.raw)}% of ${s.n}`;
  }
}

function tier(score: number): string {
  if (score >= 85) return 'elite';
  if (score >= 70) return 'strong';
  if (score >= 50) return 'solid';
  if (score >= 30) return 'growing';
  return 'early';
}

/** 1–100 skill bars with an uncertainty band, "plays like ~X" and the raw number. */
export function SkillBars({ report, compact, baseline }: { report: SkillReport; compact?: boolean; baseline?: SkillReport | null }) {
  const fitted = SKILL_NORMS.generatedAt !== null;
  return (
    <div className="skills">
      {!fitted && <p className="muted small">Skill norms haven't been generated for this build yet, so only raw values are shown.</p>}
      {report.skills.map((s) => {
        const info = SKILL_INFO[s.id];
        const score = s.score;
        const pm = s.plusMinus ?? 0;
        const lo = score === null ? 0 : Math.max(1, score - pm);
        const hi = score === null ? 0 : Math.min(100, score + pm);
        return (
          <div key={s.id} className={`skill-row${s.confident && s.weight >= 0.35 ? '' : ' tentative'}${score === null ? ' unscored' : ''}`} title={info.what}>
            <div className="skill-head">
              <span className="skill-name">{info.label}</span>
              <span className="skill-score">
                {score === null ? '—' : score}
                {score !== null && pm > 0 && <span className="muted small"> ±{pm}</span>}
                {(() => {
                  const b = baseline?.skills.find((x) => x.id === s.id)?.score;
                  if (score === null || b === null || b === undefined) return null;
                  const d = score - b;
                  if (Math.abs(d) < 1) return null;
                  return (
                    <span className={`skill-delta ${d > 0 ? 'up' : 'down'}`} title="Change since your placement test">
                      {d > 0 ? '▲' : '▼'}
                      {Math.abs(d)}
                    </span>
                  );
                })()}
              </span>
            </div>
            <div className="skill-track" role="img" aria-label={score === null ? `${info.label}: not enough data` : `${info.label}: ${score} out of 100, plus or minus ${pm}`}>
              {score !== null && (
                <>
                  <div className="skill-band" style={{ left: `${lo}%`, width: `${Math.max(1, hi - lo)}%` }} />
                  <div className={`skill-fill t-${tier(score)}`} style={{ width: `${score}%` }} />
                </>
              )}
            </div>
            {!compact && (
              <div className="skill-sub muted small">
                {score === null
                  ? `${s.n === 0 ? 'No data yet' : rawText(s)} · not scored: too few chances per game to measure reliably`
                  : [s.weight < 0.35 ? 'Mostly your overall level so far' : s.confident ? null : 'Needs more games', `plays like ~${s.ratingEq}`, s.n ? rawText(s) : null].filter(Boolean).join(' · ')}
              </div>
            )}
          </div>
        );
      })}
      {report.variety && (
        <div className="skill-row style-dial" title="A style, not a skill: how often you change your first moves.">
          <div className="skill-head">
            <span className="skill-name">Opening variety</span>
            <span className="skill-score">{report.variety.score}</span>
          </div>
          <div className="skill-track">
            <div className="skill-fill t-variety" style={{ width: `${report.variety.score}%` }} />
          </div>
          {!compact && (
            <div className="skill-sub muted small">
              Style, not skill · {report.variety.distinct} different starts in {report.variety.games} games
            </div>
          )}
        </div>
      )}
    </div>
  );
}
