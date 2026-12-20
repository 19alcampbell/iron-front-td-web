import { difficultyLabel } from "../game/catalog";
import type { MatchResult } from "../game/types";

export function Debrief({
  result,
  payout,
  onHome,
  onRetry,
}: {
  result: MatchResult;
  payout: { warCredits: number; commandXp: number; commandStars: number; notes: string[] };
  onHome: () => void;
  onRetry: () => void;
}) {
  return (
    <div className="debrief">
      <div className={`debrief-card ${result.victory ? "win" : "loss"}`}>
        <p className="eyebrow">{result.victory ? "MISSION COMPLETE" : "POSITION OVERRUN"}</p>
        <h1>{result.victory ? "Victory" : "Defeat"}</h1>
        <p>
          Boot Camp Proving Grounds · {difficultyLabel(result.difficulty)} · Wave {result.victory ? result.endWave : result.wave}/
          {result.endWave}
        </p>
        <div className="debrief-grid">
          <div>
            <span>War Credits</span>
            <b>+{payout.warCredits}</b>
          </div>
          <div>
            <span>Command XP</span>
            <b>+{payout.commandXp}</b>
          </div>
          <div>
            <span>Command Stars</span>
            <b>+{payout.commandStars}</b>
          </div>
          <div>
            <span>Destroyed</span>
            <b>{result.enemiesDestroyed}</b>
          </div>
          <div>
            <span>Lives</span>
            <b>
              {result.lives}/{result.maxLives}
            </b>
          </div>
        </div>
        {result.mvpTower && <p className="mvp">MVP Tower: {result.mvpTower.replaceAll("_", " ")}</p>}
        {result.titanDefeated && <p className="mvp">M1-Titan Heavy Dropship destroyed</p>}
        {payout.notes.map((n) => (
          <p key={n} className="note">
            {n}
          </p>
        ))}
        <div className="debrief-actions">
          <button onClick={onRetry}>Retry</button>
          <button className="primary" onClick={onHome}>
            Home
          </button>
        </div>
      </div>
    </div>
  );
}
