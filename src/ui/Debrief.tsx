import { artUrl, towerIconPath } from "../game/assets";
import { designTowerById, difficultyLabel, mapsDesign } from "../game/catalog";
import type { MatchResult } from "../game/types";
import { specialOpsById } from "../meta/specialOps";

function starsFor(result: MatchResult): number {
  const lifeRatio = result.maxLives > 0 ? result.lives / result.maxLives : 0;
  if (result.victory && result.continueUsed) return Math.min(2, lifeRatio >= 0.3 ? 2 : 1);
  if (result.victory && lifeRatio >= 0.7) return 3;
  if (result.victory && lifeRatio >= 0.3) return 2;
  if (result.victory || result.wave >= Math.ceil(result.endWave * 0.45)) return 1;
  return 1;
}

function towerName(typeId: string): string {
  return designTowerById[typeId]?.name ?? typeId.replaceAll("_", " ");
}

function modeBadge(result: MatchResult): string {
  if (result.sandbox) return "SANDBOX";
  if (result.weeklyBoss) return "WEEKLY BOSS";
  if (result.specialOps) return specialOpsById[result.specialOps]?.name.toUpperCase() ?? result.specialOps.toUpperCase();
  if (result.isDailyOp) return "DAILY OPS";
  return difficultyLabel(result.difficulty).toUpperCase();
}

export function Debrief({
  result,
  payout,
  onHome,
  onRetry,
  onFreeplay,
}: {
  result: MatchResult;
  payout: { warCredits: number; commandXp: number; commandStars: number; notes: string[]; goldStars?: number };
  onHome: () => void;
  onRetry: () => void;
  onFreeplay?: () => void;
}) {
  const stars = starsFor(result);
  const damage = Math.round(Object.values(result.damageByTower).reduce((sum, n) => sum + n, 0));
  const mapName = mapsDesign.maps.find((m) => m.id === result.mapId)?.name ?? result.mapId.replaceAll("_", " ");
  const rows = Object.entries(result.damageByTower)
    .filter(([id]) => id !== "hero" && id !== "mines" && id !== "airstrike" && id !== "a10" && id !== "sapper")
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const mvp = result.mvp;
  const wavesCleared = result.victory ? result.endWave : Math.max(0, result.wave - (result.victory ? 0 : 1));

  return (
    <div className="debrief" data-testid="battle-summary">
      <div className={`debrief-card ${result.victory ? "win" : "loss"}`}>
        <p className="eyebrow">TACTICAL AFTER-ACTION REPORT</p>
        <h1>{result.victory ? "Victory" : "Defeat"}</h1>
        <div className="star-row" data-testid="star-rating" aria-label={`${stars} stars`}>
          {[1, 2, 3].map((n) => (
            <i key={n} className={n <= stars ? "on" : ""}>
              ★
            </i>
          ))}
        </div>
        {result.victory && result.continueUsed && <p className="note" data-testid="continue-star-cap">2★ max (Continue used)</p>}
        <p>
          {mapName} · Wave {result.victory ? result.endWave : result.wave}/{result.endWave}
        </p>

        {mvp && (
          <div className="mvp-card" data-testid="summary-mvp">
            <img src={artUrl(towerIconPath(mvp.typeId))} alt="" />
            <div>
              <span className="mvp-badge">★ MVP</span>
              <b>{towerName(mvp.typeId)}</b>
              <small>
                TIER {mvp.pathA}-{mvp.pathB} · {Math.round(mvp.damage).toLocaleString()} DMG · {mvp.kills} KILLS
              </small>
            </div>
          </div>
        )}

        <div className="damage-breakdown" data-testid="damage-breakdown">
          <b>DAMAGE BREAKDOWN</b>
          {rows.length === 0 && <small>No tower damage recorded.</small>}
          {rows.map(([id, value]) => {
            const pct = damage > 0 ? Math.round((value / damage) * 100) : 0;
            return (
              <div key={id} className="damage-row" data-testid={`damage-row-${id}`}>
                <span>{towerName(id)}</span>
                <i>
                  <em style={{ width: `${pct}%` }} />
                </i>
                <strong>
                  {Math.round(value).toLocaleString()} · {pct}%
                </strong>
              </div>
            );
          })}
        </div>

        <div className="debrief-grid mission-strip" data-testid="mission-strip">
          <div>
            <span>Waves Cleared</span>
            <b data-testid="summary-waves">{wavesCleared}</b>
          </div>
          <div>
            <span>Mode</span>
            <b data-testid="summary-mode">{modeBadge(result)}</b>
          </div>
          <div>
            <span>War Credits</span>
            <b data-testid="summary-credits">+{payout.warCredits}</b>
          </div>
          <div>
            <span>Gold Stars</span>
            <b data-testid="summary-stars">+{payout.goldStars ?? 0} GS</b>
          </div>
        </div>
        {result.titanDefeated && <p className="mvp">M1-Titan Heavy Dropship destroyed</p>}
        {payout.notes.map((n) => (
          <p key={n} className="note">
            {n}
          </p>
        ))}
        <div className="debrief-actions">
          {result.victory && onFreeplay && !result.sandbox && !result.weeklyBoss && (
            <button className="primary" data-testid="summary-freeplay" onClick={onFreeplay}>
              CONTINUE INTO FREEPLAY
            </button>
          )}
          <button data-testid="summary-replay" onClick={onRetry}>
            REPLAY
          </button>
          <button className="primary" data-testid="summary-hq" onClick={onHome}>
            COMMAND HQ
          </button>
        </div>
      </div>
    </div>
  );
}
