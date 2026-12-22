import { useEffect, useRef, useState } from "react";
import { loadArt } from "./game/assets";
import { applyAudioSettings, setMusicMode, sfx } from "./game/audio";
import type { DifficultyId, MatchResult, SpecialOpsId } from "./game/types";
import { applyMatchResult, applySpecialOpsAndWeekly, discover, loadSave, persist, type SaveData } from "./meta/save";
import { clearActiveRun, loadActiveRun, type ActiveRunSave } from "./meta/runSave";
import { HomeScreen } from "./ui/HomeScreen";
import { PrivacyGate, privacyAccepted } from "./ui/PrivacyGate";
import { MatchScreen } from "./ui/MatchScreen";
import { Debrief } from "./ui/Debrief";

type Screen = "home" | "match" | "debrief";

export interface PendingMatch {
  difficulty: DifficultyId;
  heroId: string | null;
  consumables: string[];
  mapId: string;
  resume: ActiveRunSave | null;
  isDailyOp?: boolean;
  dailyModifier?: "armored" | "air" | "fast" | "hvt" | null;
  specialOps?: SpecialOpsId | null;
  sandbox?: boolean;
  weeklyBoss?: boolean;
}

export default function App() {
  const [save, setSave] = useState<SaveData>(() => {
    const s = loadSave();
    applyAudioSettings(s.settings);
    return s;
  });
  const [screen, setScreen] = useState<Screen>("home");
  const [pending, setPending] = useState<PendingMatch | null>(null);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [payout, setPayout] = useState<{ warCredits: number; goldStars?: number; commandXp: number; commandStars: number; notes: string[] } | null>(null);
  const [motion, setMotion] = useState("");
  const prevScreen = useRef(screen);
  const [portraitOk, setPortraitOk] = useState(() => sessionStorage.getItem("iron-front-portrait-ok") === "1");
  const [privacyOk, setPrivacyOk] = useState(() => privacyAccepted());

  useEffect(() => {
    void loadArt();
  }, []);

  useEffect(() => {
    if (prevScreen.current === screen) return;
    sfx.whoosh();
    setMusicMode(screen === "match" ? "battle" : "hq");
    setMotion(screen === "match" ? "to-battle" : "to-home");
    prevScreen.current = screen;
    const timer = window.setTimeout(() => setMotion(""), 260);
    return () => window.clearTimeout(timer);
  }, [screen]);

  return (
    <div className={`app-shell ${motion}`} onPointerDown={() => sfx.unlock()}>
      {!portraitOk && (
        <div className="rotate-banner" data-testid="rotate-banner">
          <span>Rotate phone to Landscape for the best Iron Front experience</span>
          <button
            data-testid="play-portrait"
            onClick={() => {
              sessionStorage.setItem("iron-front-portrait-ok", "1");
              setPortraitOk(true);
            }}
          >
            Play in Portrait
          </button>
        </div>
      )}
      {!privacyOk && <PrivacyGate onAccept={() => setPrivacyOk(true)} />}
      {privacyOk && screen === "home" && (
        <HomeScreen
          save={save}
          onSave={(next) => {
            persist(next);
            setSave({ ...next });
          }}
          onDeploy={(match) => {
            setPending(match);
            setScreen("match");
          }}
        />
      )}
      {privacyOk && screen === "match" && pending && (
        <MatchScreen
          save={save}
          pending={pending}
          onSave={(next) => {
            persist(next);
            setSave({ ...next });
          }}
          onExit={() => {
            setPending(null);
            setScreen("home");
          }}
          onFinished={(res, discovered) => {
            const next = { ...loadSave() };
            discover(next, discovered);
            const pay = applyMatchResult(next, res);
            const extra = applySpecialOpsAndWeekly(next, res);
            pay.warCredits += extra.warCredits;
            pay.goldStars = (pay.goldStars ?? 0) + extra.goldStars;
            pay.notes = [...pay.notes, ...extra.notes];
            if (res.victory && res.isDailyOp && !res.sandbox) {
              const today = new Date();
              const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
              if (next.dailyOpsDate !== key) {
                next.dailyOpsDate = key;
                next.warCredits += 350;
                next.goldStars += 25;
                pay.warCredits += 350;
                pay.goldStars = (pay.goldStars ?? 0) + 25;
                pay.notes = [...pay.notes, "Daily Ops bonus: +350 WC and +25 Gold Stars"];
              }
            }
            persist(next);
            setSave({ ...next });
            setResult(res);
            setPayout(pay);
            setPending(null);
            setScreen("debrief");
          }}
        />
      )}
      {privacyOk && screen === "debrief" && result && payout && (
        <Debrief
          result={result}
          payout={payout}
          onHome={() => {
            clearActiveRun();
            setScreen("home");
          }}
          onRetry={() => {
            clearActiveRun();
            setPending({
              difficulty: result.difficulty,
              heroId: result.heroId,
              consumables: [],
              mapId: result.mapId,
              resume: null,
              specialOps: result.specialOps,
              sandbox: result.sandbox,
              weeklyBoss: result.weeklyBoss,
            });
            setScreen("match");
          }}
          onFreeplay={() => {
            const run = loadActiveRun();
            if (!run) return;
            setPending({
              difficulty: run.difficulty,
              heroId: run.heroId,
              consumables: run.consumables,
              mapId: run.mapId,
              resume: { ...run, freeplay: true, waveActive: false },
            });
            setScreen("match");
          }}
        />
      )}
    </div>
  );
}
