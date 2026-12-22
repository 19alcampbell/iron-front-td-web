import { useRef, useState } from "react";
import { PrivacyPolicyBody } from "./PrivacyGate";
import { applyAudioSettings, sfx } from "../game/audio";
import { exportSaveCode, importSaveCode, persist, type SaveData } from "../meta/save";

export function SettingsGear({
  save,
  onSave,
}: {
  save: SaveData;
  onSave: (s: SaveData) => void;
}) {
  const [open, setOpen] = useState(false);
  const [backupNote, setBackupNote] = useState("");
  const [importCode, setImportCode] = useState("");
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const settings = save.settings;
  const saveRef = useRef(save);
  saveRef.current = save;

  function commit(next: SaveData) {
    saveRef.current = next;
    persist(next);
    applyAudioSettings(next.settings);
    onSave({ ...next });
  }

  function patch(partial: Partial<SaveData["settings"]>) {
    sfx.ui();
    const current = saveRef.current;
    commit({
      ...current,
      settings: {
        ...current.settings,
        ...partial,
        sound: partial.muteAll === true ? false : partial.muteAll === false ? true : current.settings.sound,
      },
    });
  }

  return (
    <div className="settings-wrap">
      <button
        className="settings-gear"
        data-testid="settings-gear"
        aria-label="Settings"
        onClick={() => {
          sfx.ui();
          setOpen((v) => !v);
        }}
      >
        ⚙
      </button>
      {open && (
        <>
        <button className="settings-backdrop" data-testid="settings-backdrop" aria-label="Close settings" onClick={() => setOpen(false)} />
        <div className="settings-pop" data-testid="settings-modal" role="dialog" aria-label="Settings">
          <header>
            <b>SETTINGS</b>
            <button data-testid="settings-close" onClick={() => setOpen(false)}>
              Close
            </button>
          </header>
          <label>
            Music Volume {Math.round(settings.musicVolume * 100)}%
            <input
              data-testid="music-volume"
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(settings.musicVolume * 100)}
              onInput={(e) => patch({ musicVolume: Number((e.target as HTMLInputElement).value) / 100, muteAll: false, sound: true })}
              onChange={(e) => patch({ musicVolume: Number(e.target.value) / 100, muteAll: false, sound: true })}
            />
          </label>
          <label>
            SFX Volume {Math.round(settings.sfxVolume * 100)}%
            <input
              data-testid="sfx-volume"
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(settings.sfxVolume * 100)}
              onInput={(e) => patch({ sfxVolume: Number((e.target as HTMLInputElement).value) / 100, masterVolume: Number((e.target as HTMLInputElement).value) / 100, muteAll: false, sound: true })}
              onChange={(e) => patch({ sfxVolume: Number(e.target.value) / 100, masterVolume: Number(e.target.value) / 100, muteAll: false, sound: true })}
            />
          </label>
          <label className="settings-toggle">
            <span>Mute All</span>
            <input data-testid="mute-all" type="checkbox" checked={settings.muteAll} onChange={(e) => patch({ muteAll: e.target.checked, sound: !e.target.checked })} />
          </label>
          <label className="settings-toggle">
            <span>Haptics</span>
            <input data-testid="haptics-toggle" type="checkbox" checked={settings.haptics} onChange={(e) => patch({ haptics: e.target.checked })} />
          </label>
          <label className="settings-toggle">
            <span>Screen Shake</span>
            <input data-testid="shake-toggle" type="checkbox" checked={settings.screenShake} onChange={(e) => patch({ screenShake: e.target.checked })} />
          </label>
          <label className="settings-toggle">
            <span>Tactical Tips</span>
            <input
              data-testid="tips-toggle"
              type="checkbox"
              checked={settings.tacticalTips}
              onChange={(e) => patch({ tacticalTips: e.target.checked })}
            />
          </label>
          <button data-testid="settings-privacy" onClick={() => setPrivacyOpen(true)}>
            PRIVACY POLICY
          </button>
          <a className="settings-link" data-testid="settings-support" href="./support.html" target="_blank" rel="noreferrer">
            SUPPORT
          </a>
          <button
            data-testid="replay-boot-camp"
            onClick={() => {
              sfx.ui();
              localStorage.removeItem("ironfront_tutorial_done");
              window.dispatchEvent(new Event("ironfront-replay-tutorial"));
            }}
          >
            Replay Boot Camp
          </button>
          <button
            data-testid="reset-tips"
            onClick={() => {
              sfx.ui();
              commit({ ...save, tipsSeen: [] });
            }}
          >
            Reset Tips
          </button>
          <div className="save-backup" data-testid="save-backup">
            <b>SAVE BACKUP</b>
            <button
              data-testid="copy-save-code"
              onClick={() => {
                sfx.ui();
                const code = exportSaveCode(save);
                void navigator.clipboard?.writeText(code).catch(() => undefined);
                setBackupNote("COPIED ✓");
              }}
            >
              COPY SAVE CODE
            </button>
            <textarea
              data-testid="import-save-input"
              value={importCode}
              onChange={(e) => setImportCode(e.target.value)}
              placeholder="Paste save code"
              rows={2}
            />
            <button
              data-testid="import-save-code"
              onClick={() => {
                sfx.ui();
                const restored = importSaveCode(save, importCode);
                if (!restored) {
                  setBackupNote("INVALID SAVE CODE");
                  return;
                }
                onSave(restored);
                setBackupNote("SAVE RESTORED ✓");
              }}
            >
              IMPORT SAVE CODE
            </button>
            {backupNote && <small data-testid="save-backup-note">{backupNote}</small>}
          </div>
        </div>
        </>
      )}
      {privacyOpen && (
        <div className="privacy-sheet-back" data-testid="settings-privacy-sheet">
          <div className="privacy-sheet">
            <header>
              <b>PRIVACY POLICY</b>
              <button data-testid="settings-privacy-close" onClick={() => setPrivacyOpen(false)}>
                Close
              </button>
            </header>
            <PrivacyPolicyBody />
            <a href="./privacy.html" target="_blank" rel="noreferrer">
              Open privacy.html
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
