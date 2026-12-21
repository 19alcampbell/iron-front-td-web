import { useEffect, useRef } from "react";

const IMAGE_W = 1280;
const IMAGE_H = 720;
const OBJECT_POS_X = 0.38;
const OBJECT_POS_Y = 0.18;

const SHORE: Array<[number, number]> = [
  [0.12, 0.22],
  [0.18, 0.16],
  [0.28, 0.12],
  [0.4, 0.1],
  [0.52, 0.14],
  [0.62, 0.12],
  [0.74, 0.18],
  [0.84, 0.28],
  [0.88, 0.4],
  [0.82, 0.52],
  [0.74, 0.62],
  [0.62, 0.7],
  [0.5, 0.74],
  [0.38, 0.7],
  [0.26, 0.64],
  [0.16, 0.54],
  [0.1, 0.42],
  [0.1, 0.32],
  [0.46, 0.42],
  [0.58, 0.48],
];

const BEACONS: Array<[number, number, number]> = [
  [632 / IMAGE_W, 72 / IMAGE_H, 0],
  [910 / IMAGE_W, 168 / IMAGE_H, 1.1],
  [300 / IMAGE_W, 168 / IMAGE_H, 2.2],
  [1048 / IMAGE_W, 318 / IMAGE_H, 0.6],
];

function coverMap(cw: number, ch: number) {
  const scale = Math.max(cw / IMAGE_W, ch / IMAGE_H);
  const dw = IMAGE_W * scale;
  const dh = IMAGE_H * scale;
  return { scale, ox: (cw - dw) * OBJECT_POS_X, oy: (ch - dh) * OBJECT_POS_Y };
}

function drawFlag(
  ctx: CanvasRenderingContext2D,
  poleX: number,
  poleY: number,
  scale: number,
  time: number,
) {
  const poleH = 56 * scale;
  const flagW = 44 * scale;
  const flagH = 30 * scale;
  ctx.save();
  ctx.strokeStyle = "#d7c48a";
  ctx.lineWidth = Math.max(1.2, 2.2 * scale);
  ctx.beginPath();
  ctx.moveTo(poleX, poleY);
  ctx.lineTo(poleX, poleY - poleH);
  ctx.stroke();
  ctx.fillStyle = "#f2b705";
  ctx.beginPath();
  ctx.arc(poleX, poleY - poleH, Math.max(1.4, 2.2 * scale), 0, Math.PI * 2);
  ctx.fill();

  const strips = 14;
  const top = poleY - poleH + 2 * scale;
  for (let i = 0; i < strips; i++) {
    const t = i / strips;
    const x = poleX + t * flagW;
    const wave = Math.sin(time * 5.2 + t * 5.4) * (2.2 + t * 5.5) * scale;
    const lift = Math.cos(time * 4.1 + t * 3.2) * t * 1.6 * scale;
    const shade = 0.72 + 0.28 * Math.sin(time * 5.2 + t * 5.4 + 0.6);
    ctx.fillStyle = `rgba(${Math.round(28 * shade)}, ${Math.round(78 * shade)}, ${Math.round(168 * shade)}, 0.96)`;
    ctx.fillRect(x, top + wave + lift, flagW / strips + 0.6, flagH);
  }
  const starX = poleX + flagW * 0.42;
  const starWave = Math.sin(time * 5.2 + 0.42 * 5.4) * (2.2 + 0.42 * 5.5) * scale;
  ctx.fillStyle = "#f4f7fb";
  ctx.beginPath();
  const sy = top + starWave + flagH * 0.48;
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const r = 4.2 * scale;
    const px = starX + Math.cos(a) * r;
    const py = sy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
    const b = a + Math.PI / 5;
    ctx.lineTo(starX + Math.cos(b) * r * 0.42, sy + Math.sin(b) * r * 0.42);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function IslandAmbience() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let running = true;
    const start = performance.now();

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now: number) => {
      if (!running) return;
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      const time = (now - start) / 1000;
      const map = coverMap(w, h);
      ctx.clearRect(0, 0, w, h);

      // Soft drifting haze / sunbeam clouds.
      for (let i = 0; i < 3; i++) {
        const drift = ((time * (8 + i * 3) + i * 180) % (w + 220)) - 110;
        const cy = h * (0.12 + i * 0.08) + Math.sin(time * 0.35 + i) * 6;
        const grd = ctx.createRadialGradient(drift, cy, 8, drift, cy, 90 + i * 18);
        grd.addColorStop(0, "rgba(232, 240, 248, 0.16)");
        grd.addColorStop(1, "rgba(232, 240, 248, 0)");
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.ellipse(drift, cy, 110 + i * 16, 28 + i * 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const beamX = w * 0.62 + Math.sin(time * 0.2) * 18;
      const beam = ctx.createLinearGradient(beamX, 0, beamX - 40, h * 0.55);
      beam.addColorStop(0, "rgba(255, 236, 180, 0.10)");
      beam.addColorStop(1, "rgba(255, 236, 180, 0)");
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(beamX, 0);
      ctx.lineTo(beamX + 36, 0);
      ctx.lineTo(beamX - 10, h * 0.58);
      ctx.lineTo(beamX - 48, h * 0.58);
      ctx.closePath();
      ctx.fill();

      // Shoreline glints.
      for (let i = 0; i < SHORE.length; i++) {
        const [nx, ny] = SHORE[i];
        const x = map.ox + nx * IMAGE_W * map.scale;
        const y = map.oy + ny * IMAGE_H * map.scale;
        const pulse = 0.25 + 0.75 * Math.max(0, Math.sin(time * 2.4 + i * 0.85));
        ctx.fillStyle = `rgba(186, 230, 255, ${0.18 + pulse * 0.45})`;
        ctx.beginPath();
        ctx.ellipse(x, y, 5 + pulse * 4, 1.6 + pulse, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Flag on the HQ mast. Image-space pole sits on the blue HQ roof.
      const poleX = map.ox + 317 * map.scale;
      const poleY = map.oy + 126 * map.scale;
      drawFlag(ctx, poleX, poleY, map.scale, time);

      // Blinking radar / helipad / mast beacons.
      for (const [nx, ny, phase] of BEACONS) {
        const x = map.ox + nx * IMAGE_W * map.scale;
        const y = map.oy + ny * IMAGE_H * map.scale;
        const on = Math.sin(time * 3.4 + phase) > 0.15;
        if (!on) continue;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, 10);
        glow.addColorStop(0, "rgba(255, 92, 72, 0.95)");
        glow.addColorStop(1, "rgba(255, 92, 72, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(draw);
    };

    const onVis = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
      } else {
        raf = requestAnimationFrame(draw);
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    document.addEventListener("visibilitychange", onVis);
    raf = requestAnimationFrame(draw);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return <canvas ref={canvasRef} className="island-ambience" data-testid="island-ambience" aria-hidden="true" />;
}
