import { useState } from "react";

export const PRIVACY_KEY = "ironfront_privacy_accepted_v1";

export function privacyAccepted(): boolean {
  return localStorage.getItem(PRIVACY_KEY) === "true";
}

export function PrivacyPolicyBody() {
  return (
    <div className="privacy-copy">
      <p>Effective Date: December 21, 2026. Developer: Austin Campbell.</p>
      <p>Iron Front TD does not collect, sell, or share personal information, and uses no third-party advertising networks or tracking SDKs.</p>
      <p>Game progress, settings, and stats are stored locally on your device. On iOS, progress may optionally sync through your private Apple iCloud / CloudKit database, which the developer cannot access.</p>
      <p>On iOS, optional leaderboards, achievements, and in-app purchases are handled directly by Apple under Apple’s privacy policy.</p>
      <p>We do not knowingly collect personal information from children.</p>
      <p>
        Policy updates are posted on the hosted Privacy Policy page. Contact:{" "}
        <a href="mailto:austinc2000@icloud.com">austinc2000@icloud.com</a>.
      </p>
    </div>
  );
}

export function PrivacyGate({ onAccept }: { onAccept: () => void }) {
  const [agreed, setAgreed] = useState(false);
  const [sheet, setSheet] = useState(false);

  return (
    <div className="privacy-gate" data-testid="privacy-gate" role="dialog" aria-modal="true" aria-label="Privacy Policy">
      <div className="privacy-card">
        <h2>PRIVACY POLICY</h2>
        <p>
          Iron Front TD keeps your progress on this device, and on iOS may optionally sync through your private Apple iCloud. Optional Game Center
          leaderboards are handled by Apple. We collect no personal data and use no third-party ads or tracking.
        </p>
        <div className="privacy-links">
          <button type="button" data-testid="privacy-read" onClick={() => setSheet(true)}>
            READ FULL PRIVACY POLICY
          </button>
          <a href="./privacy.html" target="_blank" rel="noreferrer" data-testid="privacy-html-link">
            Open privacy.html
          </a>
        </div>
        <label className="privacy-check">
          <input
            data-testid="privacy-agree"
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          <span>I have read and agree to the Privacy Policy</span>
        </label>
        <button
          className="cta"
          data-testid="privacy-accept"
          disabled={!agreed}
          onClick={() => {
            if (!agreed) return;
            localStorage.setItem(PRIVACY_KEY, "true");
            onAccept();
          }}
        >
          ACCEPT &amp; PLAY
        </button>
      </div>
      {sheet && (
        <div className="privacy-sheet-back" data-testid="privacy-sheet">
          <div className="privacy-sheet">
            <header>
              <b>PRIVACY POLICY</b>
              <button data-testid="privacy-sheet-close" onClick={() => setSheet(false)}>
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
