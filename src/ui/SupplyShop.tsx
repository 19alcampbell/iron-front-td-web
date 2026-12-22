import { useState } from "react";
import { sfx } from "../game/audio";
import {
  GS_PACKS,
  POWER_OFFERS,
  WC_GRANTS,
  buyPower,
  buyWarCredits,
  canBuyPower,
  ownedForOffer,
  type PowerOffer,
  type ShopCurrency,
} from "../meta/supplyShop";
import type { SaveData } from "../meta/save";

type ShopTab = "powers" | "credits" | "stars";

function PowerIcon({ id }: { id: string }) {
  if (id === "mines") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="22" r="10" fill="#3a4632" stroke="#f2b705" strokeWidth="2" />
        <path d="M20 8v6M12 14l4 3M28 14l-4 3" stroke="#f2b705" strokeWidth="2" />
      </svg>
    );
  }
  if (id === "emp") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="12" fill="none" stroke="#7eb6ff" strokeWidth="2" />
        <path d="M22 8l-8 14h7l-3 10 10-16h-7z" fill="#f2b705" />
      </svg>
    );
  }
  if (id === "drop") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M8 16h24l-3 14H11z" fill="#6a5438" stroke="#f2b705" strokeWidth="2" />
        <path d="M14 16c0-6 12-6 12 0" fill="none" stroke="#d7e6ff" strokeWidth="2" />
      </svg>
    );
  }
  if (id === "a10") {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M4 22h32l-6-6H10z" fill="#5d7348" stroke="#d7e6ff" strokeWidth="1.5" />
        <path d="M18 16V8h4v8" stroke="#f2b705" strokeWidth="2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <rect x="8" y="12" width="24" height="18" rx="3" fill="#3a2a14" stroke="#f2b705" strokeWidth="2" />
      <path d="M8 18h24" stroke="#f2b705" strokeWidth="2" />
    </svg>
  );
}

export function SupplyShop({
  save,
  onBuy,
  onClose,
}: {
  save: SaveData;
  onBuy: (next: SaveData, message: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<ShopTab>("powers");
  const [iapNote, setIapNote] = useState(false);

  const purchasePower = (offer: PowerOffer, currency: ShopCurrency) => {
    const next = buyPower(save, offer, currency);
    if (!next) {
      sfx.deny();
      return;
    }
    sfx.cash();
    onBuy(next, `${offer.name} ${offer.qtyLabel} added`);
  };

  return (
    <div className="daily-modal shop-modal" data-testid="shop-modal" onClick={onClose}>
      <div className="daily-sheet supply-shop" data-testid="supply-shop" onClick={(e) => e.stopPropagation()}>
        <header className="shop-head">
          <h2>SUPPLY SHOP</h2>
          <div className="shop-balances">
            <span className="hq-pill credits" data-testid="shop-wc">
              <b>{save.warCredits.toLocaleString()} WC</b>
            </span>
            <span className="hq-pill gold" data-testid="shop-gs">
              <b>{save.goldStars.toLocaleString()} GS</b>
            </span>
          </div>
          <button data-testid="shop-close" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="path-tabs shop-tabs">
          <button className={tab === "powers" ? "on" : ""} data-testid="shop-tab-powers" onClick={() => setTab("powers")}>
            POWERS
          </button>
          <button className={tab === "credits" ? "on" : ""} data-testid="shop-tab-credits" onClick={() => setTab("credits")}>
            WAR CREDITS
          </button>
          <button className={tab === "stars" ? "on" : ""} data-testid="shop-tab-stars" onClick={() => setTab("stars")}>
            GOLD STARS
          </button>
        </div>
        <div className="shop-body">
          {tab === "powers" &&
            POWER_OFFERS.map((offer) => (
              <article key={offer.id} className="supply-card" data-testid={`shop-offer-${offer.id}`}>
                <span className="supply-icon">
                  <PowerIcon id={offer.id} />
                </span>
                <div className="supply-copy">
                  <b>
                    {offer.name} <em>{offer.qtyLabel}</em>
                  </b>
                  <small>{offer.blurb}</small>
                  <span data-testid={`shop-owned-${offer.id}`}>
                    {offer.id === "crate" ? "×2 OF EACH POWER" : `OWNED: ${ownedForOffer(save, offer)}`}
                  </span>
                  {offer.badge && <i className="shop-badge">{offer.badge}</i>}
                </div>
                <div className="supply-buys">
                  <button
                    data-testid={`buy-${offer.id}-wc`}
                    disabled={!canBuyPower(save, offer, "wc")}
                    onClick={() => purchasePower(offer, "wc")}
                  >
                    {offer.wc} WC
                  </button>
                  <button
                    data-testid={`buy-${offer.id}-gs`}
                    disabled={!canBuyPower(save, offer, "gs")}
                    onClick={() => purchasePower(offer, "gs")}
                  >
                    {offer.gs} GS
                  </button>
                </div>
              </article>
            ))}
          {tab === "credits" &&
            WC_GRANTS.map((grant) => (
              <article key={grant.id} className="supply-card" data-testid={`shop-grant-${grant.id}`}>
                <span className="supply-icon">
                  <svg viewBox="0 0 40 40" aria-hidden="true">
                    <circle cx="20" cy="20" r="12" fill="#1c3862" stroke="#7ec8ff" strokeWidth="2" />
                    <path d="M20 12v16M14 16h9a3 3 0 0 1 0 6h-6a3 3 0 0 0 0 6h9" fill="none" stroke="#7ec8ff" strokeWidth="2" />
                  </svg>
                </span>
                <div className="supply-copy">
                  <b>{grant.name}</b>
                  <small>+{grant.wc.toLocaleString()} War Credits</small>
                  {grant.badge && <i className="shop-badge">{grant.badge}</i>}
                </div>
                <div className="supply-buys">
                  <button
                    data-testid={`buy-${grant.id}`}
                    disabled={save.goldStars < grant.gs}
                    onClick={() => {
                      const next = buyWarCredits(save, grant.id);
                      if (!next) {
                        sfx.deny();
                        return;
                      }
                      sfx.cash();
                      onBuy(next, `+${grant.wc.toLocaleString()} WC`);
                    }}
                  >
                    {grant.gs} GS
                  </button>
                </div>
              </article>
            ))}
          {tab === "stars" && (
            <>
              <p className="iap-banner">iOS APP STORE · COMING TO iOS</p>
              {GS_PACKS.map((pack) => (
                <article key={pack.id} className="supply-card" data-testid={`shop-pack-${pack.id}`}>
                  <span className="supply-icon">
                    <svg viewBox="0 0 40 40" aria-hidden="true">
                      <path d="M20 6l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#f2b705" />
                    </svg>
                  </span>
                  <div className="supply-copy">
                    <b>{pack.name}</b>
                    <small>
                      {pack.gs.toLocaleString()} GS · {pack.price}
                    </small>
                    {pack.badge && <i className="shop-badge">{pack.badge}</i>}
                  </div>
                  <div className="supply-buys">
                    <button
                      data-testid={`iap-${pack.id}`}
                      onClick={() => {
                        sfx.ui();
                        setIapNote(true);
                      }}
                    >
                      {pack.price}
                    </button>
                  </div>
                </article>
              ))}
              {iapNote && (
                <p className="iap-note" data-testid="iap-note">
                  Available via Apple App Store on iOS
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
