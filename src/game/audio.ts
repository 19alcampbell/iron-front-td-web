let ctx: AudioContext | null = null;
let enabled = true;
let muteAll = false;
let sfxVol = 0.85;
let musicVol = 0.35;
let haptics = true;
let screenShake = true;
let shakeAmp = 0;
let voices = 0;
let musicMode: "off" | "hq" | "battle" = "off";
let requestedMusic: "off" | "hq" | "battle" = "off";
let musicTimer = 0;
const lastAt = new Map<string, number>();

function audio(): AudioContext | null {
  if (!enabled || muteAll) return null;
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function setAudioEnabled(on: boolean): void {
  enabled = on;
  if (!on) musicMode = "off";
}

export function setMasterVolume(v: number): void {
  sfxVol = Math.max(0, Math.min(1, v));
}

export function applyAudioSettings(settings: {
  sound?: boolean;
  masterVolume?: number;
  sfxVolume?: number;
  musicVolume?: number;
  muteAll?: boolean;
  haptics?: boolean;
  screenShake?: boolean;
}): void {
  enabled = settings.sound !== false;
  muteAll = Boolean(settings.muteAll);
  sfxVol = Math.max(0, Math.min(1, settings.sfxVolume ?? settings.masterVolume ?? 0.85));
  musicVol = Math.max(0, Math.min(1, settings.musicVolume ?? 0.35));
  haptics = settings.haptics !== false;
  screenShake = settings.screenShake !== false;
  musicMode = !enabled || muteAll ? "off" : requestedMusic;
  if (musicMode !== "off") ensureMusic();
}

export function readShake(): number {
  const amount = shakeAmp;
  shakeAmp *= 0.78;
  if (shakeAmp < 0.15) shakeAmp = 0;
  return amount;
}

function allow(kind: string, gap: number): boolean {
  const now = performance.now();
  const prev = lastAt.get(kind) ?? 0;
  if (now - prev < gap || voices > 12) return false;
  lastAt.set(kind, now);
  return true;
}

function buzz(ms: number): void {
  if (!haptics || muteAll || !enabled) return;
  const nav = navigator as Navigator & { vibrate?: (pattern: number | number[]) => boolean };
  nav.vibrate?.(ms);
}

function bump(amount: number): void {
  if (!screenShake) return;
  shakeAmp = Math.min(7, shakeAmp + amount);
}

function vary(base: number): number {
  return base * (0.94 + Math.random() * 0.12);
}

function envGain(audioCtx: AudioContext, duration: number, peak: number): GainNode {
  const g = audioCtx.createGain();
  const level = Math.max(0.0001, peak * sfxVol);
  g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(level, audioCtx.currentTime + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + Math.max(0.03, duration));
  g.connect(audioCtx.destination);
  return g;
}

function tone(freq: number, duration: number, type: OscillatorType, peak: number, slide = 0, filterHz = 0): void {
  const audioCtx = audio();
  if (!audioCtx || !allow(`tone-${Math.round(freq)}`, 28)) return;
  voices += 1;
  const osc = audioCtx.createOscillator();
  osc.type = type;
  const start = vary(freq);
  osc.frequency.setValueAtTime(start, audioCtx.currentTime);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, start + slide), audioCtx.currentTime + duration);
  const gain = envGain(audioCtx, duration, peak);
  if (filterHz) {
    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = filterHz;
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }
  osc.start();
  osc.stop(audioCtx.currentTime + duration + 0.02);
  osc.onended = () => {
    voices = Math.max(0, voices - 1);
  };
}

function noise(duration: number, peak: number, hp = 400, kind = "noise"): void {
  const audioCtx = audio();
  if (!audioCtx || !allow(kind, 36)) return;
  voices += 1;
  const buffer = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * duration), audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  const filter = audioCtx.createBiquadFilter();
  filter.type = hp > 800 ? "highpass" : "bandpass";
  filter.frequency.value = vary(hp);
  filter.Q.value = 0.7;
  src.connect(filter);
  filter.connect(envGain(audioCtx, duration, peak));
  src.start();
  src.onended = () => {
    voices = Math.max(0, voices - 1);
  };
}

function pulseMusic(): void {
  const audioCtx = audio();
  if (!audioCtx || musicVol <= 0.01 || musicMode === "off") return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  osc.type = musicMode === "battle" ? "triangle" : "sine";
  osc.frequency.value = musicMode === "battle" ? 72 : 55;
  const gain = audioCtx.createGain();
  const level = 0.045 * musicVol;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(level, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + (musicMode === "battle" ? 0.16 : 0.42));
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = musicMode === "battle" ? 280 : 180;
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.5);
  if (musicMode === "battle") {
    const hat = audioCtx.createOscillator();
    hat.type = "square";
    hat.frequency.value = 180;
    const hg = audioCtx.createGain();
    hg.gain.setValueAtTime(0.012 * musicVol, now + 0.24);
    hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    hat.connect(hg);
    hg.connect(audioCtx.destination);
    hat.start(now + 0.24);
    hat.stop(now + 0.34);
  }
}

function ensureMusic(): void {
  if (musicTimer) return;
  musicTimer = window.setInterval(() => {
    if (musicMode === "off" || muteAll || !enabled) return;
    pulseMusic();
  }, 520);
}

export function setMusicMode(mode: "off" | "hq" | "battle"): void {
  requestedMusic = mode;
  musicMode = !enabled || muteAll ? "off" : mode;
  if (musicMode !== "off") ensureMusic();
}

export const sfx = {
  unlock(): void {
    audio();
    ensureMusic();
  },
  weapon(typeId: string): void {
    if (typeId === "sniper_nest" || typeId === "col_ghost_mercer") {
      noise(0.07, 0.2, 1400, "sniper");
      tone(520, 0.08, "triangle", 0.05, -340);
      bump(1.4);
      return;
    }
    if (typeId === "railgun_emplacement") {
      tone(180, 0.12, "sawtooth", 0.05, 420, 900);
      noise(0.06, 0.16, 1800, "rail");
      bump(2.2);
      return;
    }
    if (typeId === "flak_cannon") {
      noise(0.06, 0.16, 900, "flak");
      tone(90, 0.08, "square", 0.06, -30);
      bump(1.6);
      return;
    }
    if (typeId === "mortar_battery") {
      tone(70, 0.16, "sine", 0.1, -24);
      noise(0.18, 0.14, 180, "mortar");
      bump(2);
      return;
    }
    if (typeId === "bazooka_team" || typeId === "javelin_atgm_team" || typeId === "airstrike_hangar") {
      noise(0.14, 0.12, 500, "whoosh");
      tone(160, 0.12, "sawtooth", 0.04, 90);
      bump(1.5);
      return;
    }
    if (typeId === "flamethrower_bunker") {
      noise(0.16, 0.1, 700, "flame");
      return;
    }
    if (typeId === "cryo_emp_tower" || typeId === "capt_marcus_voltaic_cole") {
      tone(880, 0.07, "square", 0.035, 240, 2400);
      tone(1320, 0.05, "sine", 0.03, -200);
      return;
    }
    if (typeId === "attack_helicopter" || typeId === "maj_elena_valkyrie_rostova") {
      noise(0.18, 0.08, 220, "rotor");
      tone(96, 0.16, "sawtooth", 0.03, 12);
      return;
    }
    if (typeId === "heavy_mg_nest") {
      noise(0.04, 0.14, 1600, "mg");
      tone(210, 0.03, "square", 0.03, -40);
      bump(0.6);
      return;
    }
    noise(0.045, 0.15, 1100, "rifle");
    tone(190, 0.04, "square", 0.035, -70);
    bump(0.5);
  },
  gun(): void {
    this.weapon("rifle_squad");
  },
  sniper(): void {
    this.weapon("sniper_nest");
  },
  rocket(): void {
    this.weapon("bazooka_team");
  },
  explosion(): void {
    noise(0.26, 0.22, 120, "boom");
    tone(78, 0.22, "triangle", 0.08, -36);
    bump(2.4);
  },
  flak(): void {
    this.weapon("flak_cannon");
  },
  cash(): void {
    tone(980, 0.06, "sine", 0.06);
    tone(1460, 0.09, "sine", 0.045);
  },
  place(): void {
    noise(0.08, 0.16, 180, "thud");
    tone(90, 0.1, "triangle", 0.08, -30);
    bump(2);
    buzz(18);
  },
  upgrade(): void {
    tone(523, 0.1, "triangle", 0.07);
    setTimeout(() => tone(784, 0.14, "triangle", 0.07), 90);
  },
  deny(): void {
    tone(140, 0.1, "square", 0.06, -30);
  },
  leak(): void {
    tone(220, 0.16, "sawtooth", 0.07, -70);
    tone(160, 0.2, "square", 0.05, 40);
    buzz(40);
  },
  siren(): void {
    tone(540, 0.32, "sawtooth", 0.06, 160);
  },
  horn(): void {
    tone(392, 0.12, "square", 0.05);
    setTimeout(() => tone(523, 0.16, "square", 0.05), 110);
  },
  chirp(): void {
    tone(740, 0.05, "sine", 0.04);
    setTimeout(() => tone(980, 0.07, "sine", 0.035), 55);
  },
  ability(): void {
    tone(320, 0.14, "triangle", 0.07, 180);
  },
  ui(): void {
    tone(640, 0.04, "square", 0.035, 40);
    noise(0.03, 0.04, 1800, "tap");
  },
  whoosh(): void {
    noise(0.12, 0.05, 600, "whoosh-ui");
    tone(240, 0.1, "sine", 0.03, 80);
  },
  victory(): void {
    tone(392, 0.16, "triangle", 0.07);
    setTimeout(() => tone(523, 0.16, "triangle", 0.07), 130);
    setTimeout(() => tone(659, 0.28, "triangle", 0.08), 260);
  },
  defeat(): void {
    tone(196, 0.32, "sawtooth", 0.07, -70);
    noise(0.2, 0.06, 200, "defeat");
  },
};
