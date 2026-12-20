import { useEffect, useMemo, useState } from "react";
import { loadArt } from "./game/assets";
import { setAudioEnabled, setMasterVolume, sfx } from "./game/audio";
import type { DifficultyId, MatchResult } from "./game/types";
import { applyMatchResult, discover, loadSave, persist, type SaveData } from "./meta/save";
import { CommandHQ } from "./ui/CommandHQ";
import { MatchScreen } from "./ui/MatchScreen";
import { Debrief } from "./ui/Debrief";

type Screen = "hq" | "match" | "debrief";

export interface PendingMatch {
  difficulty: DifficultyId;
  heroId: string | null;
  consumables: string[];
}

export default function App() {
  const [save, setSave] = useState<SaveData>(() => {
    const s = loadSave();
    setAudioEnabled(s.settings.sound);
    setMasterVolume(s.settings.masterVolume);
    return s;
  });
  const [screen, setScreen] = useState<Screen>("hq");
  const [pending, setPending] = useState<PendingMatch | null>(null);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [payout, setPayout] = useState<{ warCredits: number; commandXp: number; notes: string[] } | null>(null);

  useEffect(() => {
    void loadArt();
  }, []);

  const api = useMemo(
    () => ({
      save,
      commit(next: SaveData) {
        persist(next);
        setSave({ ...next });
      },
      refresh() {
        setSave({ ...loadSave() });
      },
    }),
    [save],
  );

  return (
    <div className="app-shell" onPointerDown={() => sfx.unlock()}>
      {screen === "hq" && (
        <CommandHQ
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
          onExit={() => setScreen("hq")}
          onFinished={(res, discovered) => {
            const next = { ...save };
            discover(next, discovered);
            const pay = applyMatchResult(next, res);
            persist(next);
            setSave({ ...next });
            setResult(res);
            setPayout(pay);
            setScreen("debrief");
          }}
        />
      )}
      {screen === "debrief" && result && payout && (
        <Debrief
          result={result}
          payout={payout}
          onHome={() => setScreen("hq")}
          onRetry={() => setScreen("match")}
        />
      )}
      <span style={{ display: "none" }}>{api.save.rank}</span>
    </div>
  );
}
