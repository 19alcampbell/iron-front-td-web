export interface EnemyPayout {
  leak: number;
  bounty: number;
}

const PAYOUTS: Record<string, EnemyPayout> = {
  rifleman: { leak: 1, bounty: 6 },
  shock_sprinter: { leak: 1, bounty: 8 },
  shock_trooper: { leak: 1, bounty: 10 },
  armored_crew: { leak: 2, bounty: 14 },
  ghillie_stealth_scout: { leak: 2, bounty: 16 },
  riot_shield_trooper: { leak: 3, bounty: 18 },
  field_medic: { leak: 3, bounty: 20 },
  airborne_commando: { leak: 3, bounty: 24 },
  recon_humvee: { leak: 4, bounty: 28 },
  rocket_buggy: { leak: 5, bounty: 32 },
  technical_gun_truck: { leak: 5, bounty: 36 },
  armored_apc: { leak: 6, bounty: 45 },
  recon_drone: { leak: 5, bounty: 40 },
  attack_chopper: { leak: 6, bounty: 52 },
  cargo_transport: { leak: 8, bounty: 65 },
  main_battle_tank: { leak: 10, bounty: 85 },
  reactive_armor_tank: { leak: 12, bounty: 110 },
  shielded_siege_walker: { leak: 15, bounty: 130 },
  phantom_stealth_bomber: { leak: 25, bounty: 400 },
  m1_titan_heavy_dropship: { leak: 40, bounty: 550 },
  valkyrie_gunship_fortress: { leak: 60, bounty: 750 },
  leviathan_mobile_command_landship: { leak: 100, bounty: 1000 },
};

export function enemyPayout(typeId: string, fallbackLeak: number, fallbackBounty: number): EnemyPayout {
  return PAYOUTS[typeId] ?? { leak: fallbackLeak, bounty: Math.max(5, fallbackBounty) };
}
