import { useEffect, useRef, useState } from "react";
import { loadArt } from "./game/assets";
import { applyAudioSettings, setMusicMode, sfx } from "./game/audio";
import type { DifficultyId, MatchResult } from "./game/types";
import { applyMatchResult, discover, loadSave, persist, type SaveData } from "./meta/save";
import { clearActiveRun, type ActiveRunSave } from "./meta/runSave";
import { HomeScreen } from "./ui/HomeScreen";
import { MatchScreen } from "./ui/MatchScreen";
import { Debrief } from "./ui/Debrief";

type Screen = "home" | "match" | "debrief";

export interface PendingMatch {
  difficulty: DifficultyId;
  heroId: string | null;
  consumables: string[];
  mapId: string;
  resume: ActiveRunSave | null;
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
  const [payout, setPayout] = useState<{ warCredits: number; commandXp: number; commandStars: number; notes: string[] } | null>(null);
  const [motion, setMotion] = useState("");
  const prevScreen = useRef(screen);

  useEffect(() => {
    void loadArt();
  }, []);

  useEffect(() => {
    if (prevScreen.current === screen) return;
    sfx.whoosh();
    setMusicMode(screen === "match" ? "battle" : screen === "home" ? "hq" : "off");
    setMotion(screen === "match" ? "to-battle" : "to-home");
    prevScreen.current = screen;
    const timer = window.setTimeout(() => setMotion(""), 260);
    return () => window.clearTimeout(timer);
  }, [screen]);

  return (
    <div className={`app-shell ${motion}`} onPointerDown={() => sfx.unlock()}>
      {screen === "home" && (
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
      {screen === "match" && pending && (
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
            persist(next);
            clearActiveRun();
            setSave({ ...next });
            setResult(res);
            setPayout(pay);
            setPending(null);
            setScreen("debrief");
          }}
        />
      )}
      {screen === "debrief" && result && payout && (
        <Debrief
          result={result}
          payout={payout}
          onHome={() => setScreen("home")}
          onRetry={() => {
            setPending({
              difficulty: result.difficulty,
              heroId: result.heroId,
              consumables: [],
              mapId: result.mapId,
              resume: null,
            });
            setScreen("match");
          }}
        />
      )}
    </div>
  );
}
