let ctx: AudioContext | null = null;
let enabled = true;
let muteAll = false;
let sfxVol = 0.85;
let musicVol = 0.35;
let haptics = true;
let screenShake = true;
let shakeAmp = 0;
let shakeUntil = 0;
let shakeHold = 0;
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
  if (performance.now() < shakeUntil) return shakeHold;
  const amount = shakeAmp;
  shakeAmp *= 0.78;
  if (shakeAmp < 0.15) shakeAmp = 0;
  return amount;
}

export function pulseShake(px: number, ms = 180): void {
  if (!screenShake) return;
  shakeHold = Math.max(2, Math.min(4, px));
  shakeUntil = performance.now() + ms;
}

function allow(kind: string, gap: number): boolean {
  const now = performance.now();
  const prev = lastAt.get(kind) ?? 0;
  if (now - prev < gap || voices > 14) return false;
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

function jitter(base: number): number {
  return base * (0.96 + Math.random() * 0.08);
}

function noiseBurst(
  audioCtx: AudioContext,
  when: number,
  duration: number,
  peak: number,
  type: BiquadFilterType,
  freq: number,
  q = 1.1,
): void {
  voices += 1;
  const buffer = audioCtx.createBuffer(1, Math.max(1, Math.floor(audioCtx.sampleRate * duration)), audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  const filter = audioCtx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = jitter(freq);
  filter.Q.value = q;
  const gain = audioCtx.createGain();
  const level = Math.max(0.0001, peak * sfxVol);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(level, when + Math.min(0.008, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  src.start(when);
  src.stop(when + duration + 0.01);
  src.onended = () => {
    voices = Math.max(0, voices - 1);
  };
}

function subImpact(
  audioCtx: AudioContext,
  when: number,
  startHz: number,
  endHz: number,
  duration: number,
  peak: number,
  lowpass: number,
): void {
  voices += 1;
  const osc = audioCtx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(jitter(startHz), when);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, jitter(endHz)), when + duration);
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = lowpass;
  const gain = audioCtx.createGain();
  const level = Math.max(0.0001, peak * sfxVol);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(level, when + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(when);
  osc.stop(when + duration + 0.02);
  osc.onended = () => {
    voices = Math.max(0, voices - 1);
  };
}

function pulseMusic(): void {
  const audioCtx = audio();
  if (!audioCtx || musicVol <= 0.01 || musicMode === "off") return;
  const now = audioCtx.currentTime;
  const duration = musicMode === "battle" ? 0.18 : 0.36;
  const buffer = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * duration), audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = musicMode === "battle" ? 220 : 140;
  const gain = audioCtx.createGain();
  const level = 0.035 * musicVol;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(level, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  src.start(now);
  src.stop(now + duration + 0.02);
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
    const audioCtx = audio();
    if (!audioCtx || !allow(`w-${typeId}`, 40)) return;
    const now = audioCtx.currentTime;
    if (typeId === "mortar_battery" || typeId === "bazooka_team" || typeId === "javelin_atgm_team") {
      noiseBurst(audioCtx, now, 0.12, 0.16, "lowpass", 500, 0.7);
      subImpact(audioCtx, now, 90, 48, 0.08, 0.08, 220);
      bump(1.6);
      return;
    }
    noiseBurst(audioCtx, now, 0.045, 0.14, "bandpass", typeId === "sniper_nest" ? 1800 : 1400, 0.9);
    bump(0.6);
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
    const audioCtx = audio();
    if (!audioCtx || !allow("boom", 50)) return;
    const now = audioCtx.currentTime;
    noiseBurst(audioCtx, now, 0.18, 0.2, "lowpass", 280, 0.6);
    subImpact(audioCtx, now, 80, 40, 0.16, 0.12, 180);
    bump(2.4);
  },
  flak(): void {
    this.weapon("flak_cannon");
  },
  cash(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("cash", 70)) return;
    noiseBurst(audioCtx, audioCtx.currentTime, 0.028, 0.05, "bandpass", 2100, 1.4);
  },
  place(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("place", 60)) return;
    const now = audioCtx.currentTime;
    subImpact(audioCtx, now, 110, 48, 0.065, 0.16, 220);
    noiseBurst(audioCtx, now, 0.045, 0.1, "lowpass", 600, 0.7);
    noiseBurst(audioCtx, now + 0.038, 0.022, 0.12, "bandpass", 2400, 1.6);
    bump(2);
    buzz(18);
  },
  upgrade(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("upgrade", 70)) return;
    const now = audioCtx.currentTime;
    noiseBurst(audioCtx, now, 0.055, 0.12, "bandpass", 2400, 1.2);
    subImpact(audioCtx, now + 0.065, 140, 90, 0.05, 0.12, 260);
    noiseBurst(audioCtx, now + 0.065, 0.028, 0.1, "bandpass", 2800, 1.8);
  },
  sell(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("sell", 70)) return;
    const now = audioCtx.currentTime;
    noiseBurst(audioCtx, now, 0.024, 0.1, "bandpass", 2300, 1.5);
    noiseBurst(audioCtx, now + 0.055, 0.022, 0.09, "bandpass", 1700, 1.3);
  },
  deny(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("deny", 80)) return;
    const now = audioCtx.currentTime;
    subImpact(audioCtx, now, 120, 80, 0.065, 0.1, 240);
    noiseBurst(audioCtx, now, 0.03, 0.06, "bandpass", 700, 0.8);
  },
  leak(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("leak", 90)) return;
    const now = audioCtx.currentTime;
    subImpact(audioCtx, now, 85, 42, 0.15, 0.16, 180);
    noiseBurst(audioCtx, now, 0.12, 0.08, "bandpass", 450, 0.7);
    buzz(40);
  },
  siren(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("siren", 200)) return;
    noiseBurst(audioCtx, audioCtx.currentTime, 0.16, 0.08, "bandpass", 1600, 0.8);
  },
  horn(): void {
    this.wave();
  },
  wave(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("wave", 120)) return;
    const now = audioCtx.currentTime;
    noiseBurst(audioCtx, now, 0.075, 0.12, "bandpass", 2000, 0.9);
    subImpact(audioCtx, now, 95, 70, 0.06, 0.08, 200);
    noiseBurst(audioCtx, now + 0.09, 0.02, 0.09, "bandpass", 2200, 1.6);
    noiseBurst(audioCtx, now + 0.12, 0.018, 0.08, "bandpass", 2200, 1.6);
  },
  chirp(): void {
    this.ui();
  },
  ability(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("ability", 80)) return;
    noiseBurst(audioCtx, audioCtx.currentTime, 0.06, 0.1, "bandpass", 1500, 1);
  },
  ui(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("ui", 30)) return;
    const now = audioCtx.currentTime;
    const dur = 0.018 + Math.random() * 0.014;
    noiseBurst(audioCtx, now, dur, 0.07, "bandpass", 1800 + Math.random() * 1400, 1.8);
    subImpact(audioCtx, now, 280, 220, 0.012, 0.025, 500);
  },
  whoosh(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("whoosh", 80)) return;
    noiseBurst(audioCtx, audioCtx.currentTime, 0.1, 0.05, "bandpass", 700, 0.7);
  },
  victory(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("victory", 200)) return;
    const now = audioCtx.currentTime;
    noiseBurst(audioCtx, now, 0.04, 0.1, "bandpass", 1800, 1.2);
    noiseBurst(audioCtx, now + 0.08, 0.05, 0.1, "bandpass", 2100, 1.2);
    subImpact(audioCtx, now + 0.08, 100, 60, 0.12, 0.1, 200);
  },
  defeat(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("defeat", 200)) return;
    const now = audioCtx.currentTime;
    subImpact(audioCtx, now, 90, 40, 0.22, 0.14, 160);
    noiseBurst(audioCtx, now, 0.16, 0.07, "lowpass", 300, 0.6);
  },
};
