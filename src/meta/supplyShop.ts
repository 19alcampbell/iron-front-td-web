import { POWER_CAP, type PowerId } from "./powers";
import type { SaveData } from "./save";

export type ShopCurrency = "wc" | "gs";

export interface PowerOffer {
  id: string;
  name: string;
  blurb: string;
  qtyLabel: string;
  grants: Partial<Record<PowerId, number>>;
  wc: number;
  gs: number;
  badge?: string;
}

export const POWER_OFFERS: PowerOffer[] = [
  {
    id: "mines",
    name: "Road Landmines",
    blurb: "Plant armor-piercing mines on the road.",
    qtyLabel: "×3",
    grants: { road_landmines: 3 },
    wc: 120,
    gs: 5,
  },
  {
    id: "emp",
    name: "EMP Stun",
    blurb: "Stun troops, slow bosses, strip shields.",
    qtyLabel: "×3",
    grants: { emp_stun: 3 },
    wc: 180,
    gs: 8,
  },
  {
    id: "drop",
    name: "Supply Drop (+$500)",
    blurb: "Call in $500 tactical cash.",
    qtyLabel: "×3",
    grants: { supply_drop: 3 },
    wc: 150,
    gs: 6,
  },
  {
    id: "a10",
    name: "A-10 Carpet Bomb",
    blurb: "A-10 sweep along the road.",
    qtyLabel: "×2",
    grants: { a10_carpet_bomb: 2 },
    wc: 260,
    gs: 12,
  },
  {
    id: "crate",
    name: "Tactical Supply Crate",
    blurb: "Two of every tactical power.",
    qtyLabel: "×2 EACH",
    grants: { road_landmines: 2, emp_stun: 2, supply_drop: 2, a10_carpet_bomb: 2 },
    wc: 450,
    gs: 18,
    badge: "BEST VALUE",
  },
];

export const WC_GRANTS = [
  { id: "stipend", name: "Field Stipend", wc: 500, gs: 15, badge: "" },
  { id: "grant", name: "Command Grant", wc: 2000, gs: 50, badge: "+25% BONUS" },
] as const;

export const GS_PACKS = [
  { id: "recruit", name: "Recruit Pouch", gs: 100, price: "$0.99", badge: "" },
  { id: "officer", name: "Officer Chest", gs: 550, price: "$4.99", badge: "POPULAR" },
  { id: "commander", name: "Commander Vault", gs: 1300, price: "$9.99", badge: "" },
  { id: "general", name: "General's Reserve", gs: 3000, price: "$19.99", badge: "BEST VALUE" },
] as const;

export function ownedForOffer(save: SaveData, offer: PowerOffer): number {
  const ids = Object.keys(offer.grants) as PowerId[];
  if (ids.length === 1) return save.powers[ids[0]] ?? 0;
  return Math.min(...ids.map((id) => save.powers[id] ?? 0));
}

export function canBuyPower(save: SaveData, offer: PowerOffer, currency: ShopCurrency): boolean {
  const cost = currency === "wc" ? offer.wc : offer.gs;
  const balance = currency === "wc" ? save.warCredits : save.goldStars;
  if (balance < cost) return false;
  return (Object.entries(offer.grants) as [PowerId, number][]).every(
    ([id, qty]) => (save.powers[id] ?? 0) + qty <= POWER_CAP,
  );
}

export function buyPower(save: SaveData, offer: PowerOffer, currency: ShopCurrency): SaveData | null {
  if (!canBuyPower(save, offer, currency)) return null;
  const next: SaveData = {
    ...save,
    powers: { ...save.powers },
    warCredits: save.warCredits,
    goldStars: save.goldStars,
  };
  if (currency === "wc") next.warCredits -= offer.wc;
  else next.goldStars -= offer.gs;
  for (const [id, qty] of Object.entries(offer.grants) as [PowerId, number][]) {
    next.powers[id] = (next.powers[id] ?? 0) + qty;
  }
  return next;
}

export function buyWarCredits(save: SaveData, grantId: string): SaveData | null {
  const grant = WC_GRANTS.find((g) => g.id === grantId);
  if (!grant || save.goldStars < grant.gs) return null;
  return { ...save, goldStars: save.goldStars - grant.gs, warCredits: save.warCredits + grant.wc };
}
