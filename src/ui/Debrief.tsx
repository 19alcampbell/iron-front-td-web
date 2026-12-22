import { artUrl, towerIconPath } from "../game/assets";
import { difficultyLabel, mapsDesign } from "../game/catalog";
import type { MatchResult } from "../game/types";

function starsFor(result: MatchResult): number {
  const lifeRatio = result.maxLives > 0 ? result.lives / result.maxLives : 0;
  if (result.victory && result.continueUsed) return Math.min(2, lifeRatio >= 0.3 ? 2 : 1);
  if (result.victory && lifeRatio >= 0.7) return 3;
  if (result.victory && lifeRatio >= 0.3) return 2;
  if (result.victory || result.wave >= Math.ceil(result.endWave * 0.45)) return 1;
  return 1;
}

export function Debrief({
  result,
  payout,
  onHome,
  onRetry,
  onFreeplay,
}: {
  result: MatchResult;
  payout: { warCredits: number; commandXp: number; commandStars: number; notes: string[] };
  onHome: () => void;
  onRetry: () => void;
  onFreeplay?: () => void;
}) {
  const stars = starsFor(result);
  const damage = Math.round(Object.values(result.damageByTower).reduce((sum, n) => sum + n, 0));
  const mapName = mapsDesign.maps.find((m) => m.id === result.mapId)?.name ?? result.mapId.replaceAll("_", " ");
  return (
    <div className="debrief" data-testid="battle-summary">
      <div className={`debrief-card ${result.victory ? "win" : "loss"}`}>
        <p className="eyebrow">{result.victory ? "MISSION COMPLETE" : "POSITION OVERRUN"}</p>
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
          {mapName} · {difficultyLabel(result.difficulty)} · Wave {result.victory ? result.endWave : result.wave}/{result.endWave}
        </p>
        <div className="debrief-grid">
          <div>
            <span>War Credits</span>
            <b data-testid="summary-credits">+{payout.warCredits}</b>
          </div>
          <div>
            <span>Damage Dealt</span>
            <b data-testid="summary-damage">{damage.toLocaleString()}</b>
          </div>
          <div>
            <span>Towers Placed</span>
            <b data-testid="summary-towers">{result.towersPlaced}</b>
          </div>
          <div>
            <span>Lives</span>
            <b>
              {result.lives}/{result.maxLives}
            </b>
          </div>
        </div>
        {result.mvpTower && (
          <div className="mvp-card" data-testid="summary-mvp">
            <img src={artUrl(towerIconPath(result.mvpTower))} alt="" />
            <div>
              <span>MVP Tower</span>
              <b>{result.mvpTower.replaceAll("_", " ")}</b>
            </div>
          </div>
        )}
        {result.titanDefeated && <p className="mvp">M1-Titan Heavy Dropship destroyed</p>}
        {payout.notes.map((n) => (
          <p key={n} className="note">
            {n}
          </p>
        ))}
        <div className="debrief-actions">
          {result.victory && onFreeplay && (
            <button className="primary" data-testid="summary-freeplay" onClick={onFreeplay}>
              CONTINUE INTO FREEPLAY
            </button>
          )}
          <button data-testid="summary-replay" onClick={onRetry}>
            Replay
          </button>
          <button className="primary" data-testid="summary-hq" onClick={onHome}>
            Command HQ
          </button>
        </div>
      </div>
    </div>
  );
}
