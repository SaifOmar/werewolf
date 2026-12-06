import { Container, Graphics, Sprite } from "pixi.js";
import { VILLAGE_WORLD } from "@werewolf/shared";
import { bakeCanvasTexture, createNoise2D, createRandom, fbm2D, INK } from "./prng";

const CX = VILLAGE_WORLD.CENTER_X;
const CY = VILLAGE_WORLD.CENTER_Y;
const RX = VILLAGE_WORLD.WALK_RADIUS_X;
const RY = VILLAGE_WORLD.WALK_RADIUS_Y;

const drawRoundedPoly = (ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, radius = 3.5): void => {
  if (pts.length < 3) return;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 1) {
    const prev = pts[(i - 1 + pts.length) % pts.length];
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const dx1 = prev[0] - curr[0];
    const dy1 = prev[1] - curr[1];
    const dx2 = next[0] - curr[0];
    const dy2 = next[1] - curr[1];
    const len1 = Math.hypot(dx1, dy1) || 1;
    const len2 = Math.hypot(dx2, dy2) || 1;
    const r = Math.min(radius, len1 * 0.4, len2 * 0.4);
    const p1x = curr[0] + (dx1 / len1) * r;
    const p1y = curr[1] + (dy1 / len1) * r;
    const p2x = curr[0] + (dx2 / len2) * r;
    const p2y = curr[1] + (dy2 / len2) * r;
    if (i === 0) ctx.moveTo(p1x, p1y);
    else ctx.lineTo(p1x, p1y);
    ctx.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  ctx.closePath();
};

const drawDirtPath = (
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  width: number,
  random: () => number,
): void => {
  ctx.save();
  ctx.lineCap = "round";

  // Dark damp mud border
  ctx.strokeStyle = "rgba(18, 17, 16, 0.85)";
  ctx.lineWidth = width + 14;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();

  // Packed wet earth
  ctx.strokeStyle = "#2b241f";
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();

  // Worn inner earth track
  ctx.strokeStyle = "rgba(64, 54, 46, 0.55)";
  ctx.lineWidth = width * 0.5;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();

  // Weathered slate stepping stones
  const steps = Math.floor(Math.hypot(x1 - x0, y1 - y0) / 28);
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const inv = 1 - t;
    const px = inv * inv * x0 + 2 * inv * t * cx + t * t * x1 + (random() - 0.5) * width * 0.34;
    const py = inv * inv * y0 + 2 * inv * t * cy + t * t * y1 + (random() - 0.5) * width * 0.22;
    const sw = 7 + random() * 7;
    const sh = 4 + random() * 3.5;
    const rot = (random() - 0.5) * 0.7;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.fillStyle = "rgba(8, 7, 10, 0.55)";
    ctx.beginPath();
    ctx.ellipse(1, 2, sw, sh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = random() > 0.45 ? "#443e3d" : "#383333";
    ctx.strokeStyle = "rgba(12, 10, 14, 0.8)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, sw, sh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
};

export interface GroundVisual {
  root: Container;
  runeGlow: Graphics;
}

export const buildTexturedGround = (): GroundVisual => {
  const root = new Container();

  const groundTex = bakeCanvasTexture(VILLAGE_WORLD.WIDTH, VILLAGE_WORLD.HEIGHT, 1.75, (ctx, w, h) => {
    const rand = createRandom(2026);
    const noise = createNoise2D(909);

    // 1. Deep dark damp nocturnal forest floor (NO white snow, NO bright green meadow)
    const bgGrad = ctx.createRadialGradient(CX, CY, 70, CX, CY, 790);
    bgGrad.addColorStop(0, "#24221f");
    bgGrad.addColorStop(0.45, "#191c1b");
    bgGrad.addColorStop(0.78, "#111516");
    bgGrad.addColorStop(1, "#090b0e");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Subtle organic damp soil & withered pine-needle patches
    for (let i = 0; i < 420; i += 1) {
      const px = rand() * w;
      const py = rand() * h;
      const n = fbm2D(noise, px * 0.009, py * 0.009, 3);
      const r = 20 + rand() * 56;
      const color =
        n > 0.62
          ? "rgba(38, 44, 38, 0.28)"
          : n > 0.42
            ? "rgba(28, 25, 22, 0.34)"
            : "rgba(10, 12, 16, 0.38)";
      const g = ctx.createRadialGradient(px, py, 2, px, py, r);
      g.addColorStop(0, color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, r, r * 0.68, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Organic damp earth clearing border
    const clearingPts: Array<[number, number]> = [];
    const segs = 48;
    for (let i = 0; i < segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      const wobble = 1 + (fbm2D(noise, Math.cos(a) * 2.4 + 4, Math.sin(a) * 2.4 + 4, 2) - 0.5) * 0.12;
      clearingPts.push([CX + Math.cos(a) * (RX + 36) * wobble, CY + Math.sin(a) * (RY + 30) * wobble]);
    }
    ctx.save();
    drawRoundedPoly(ctx, clearingPts, 26);
    const earthGrad = ctx.createRadialGradient(CX, CY, 50, CX, CY, RX + 55);
    earthGrad.addColorStop(0, "#3d3129");
    earthGrad.addColorStop(0.6, "#2c2520");
    earthGrad.addColorStop(0.9, "#201c1a");
    earthGrad.addColorStop(1, "#161717");
    ctx.fillStyle = earthGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(12, 13, 15, 0.75)";
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.restore();

    // 4. Winding muddy footpaths to landmarks & houses
    drawDirtPath(ctx, CX, CY - 140, CX - 16, CY - 230, 600, 145, 40, rand);
    drawDirtPath(ctx, CX - 190, CY, CX - 310, CY + 12, 185, 420, 38, rand);
    drawDirtPath(ctx, CX + 190, CY, CX + 315, CY - 10, 1015, 420, 38, rand);
    drawDirtPath(ctx, CX, CY + 140, CX + 14, CY + 230, 600, 710, 40, rand);
    drawDirtPath(ctx, CX - 135, CY - 95, CX - 245, CY - 155, 290, 210, 28, rand);
    drawDirtPath(ctx, CX + 135, CY - 95, CX + 240, CY - 155, 910, 205, 28, rand);
    drawDirtPath(ctx, CX - 135, CY + 95, CX - 250, CY + 150, 285, 625, 28, rand);
    drawDirtPath(ctx, CX + 135, CY + 95, CX + 250, CY + 150, 915, 620, 28, rand);

    // 5. Hand-laid Weathered Cobblestone Village Square
    const plazaRX = 345;
    const plazaRY = 228;

    // Dark recessed mortar bed
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(CX, CY + 6, plazaRX + 14, plazaRY + 10, 0, 0, Math.PI * 2);
    const mortarGrad = ctx.createRadialGradient(CX, CY + 6, 30, CX, CY + 6, plazaRX + 18);
    mortarGrad.addColorStop(0, "#1d1614");
    mortarGrad.addColorStop(0.65, "#171416");
    mortarGrad.addColorStop(1, "rgba(23, 20, 22, 0)");
    ctx.fillStyle = mortarGrad;
    ctx.fill();
    ctx.restore();

    const rings = [
      { r: 58, count: 14, thickness: 26 },
      { r: 88, count: 20, thickness: 28 },
      { r: 120, count: 26, thickness: 30 },
      { r: 154, count: 32, thickness: 30 },
      { r: 188, count: 38, thickness: 30 },
      { r: 222, count: 44, thickness: 28 },
      { r: 256, count: 48, thickness: 26 },
      { r: 290, count: 52, thickness: 24 },
      { r: 322, count: 46, thickness: 22 },
    ];

    // Muted damp ash-slate & weathered stone tones
    const stoneTones = ["#544d4a", "#4a4443", "#5c534d", "#423e40", "#514742", "#484446"];

    rings.forEach((ring, ringIdx) => {
      const phaseOffset = (ringIdx % 2) * (Math.PI / ring.count);
      const isOuter = ringIdx >= rings.length - 2;
      for (let i = 0; i < ring.count; i += 1) {
        if (isOuter && rand() < (ringIdx === rings.length - 1 ? 0.36 : 0.16)) continue;

        const a0 = phaseOffset + (i / ring.count) * Math.PI * 2 + (rand() - 0.5) * 0.028;
        const a1 = phaseOffset + ((i + 1) / ring.count) * Math.PI * 2 - 0.034 + (rand() - 0.5) * 0.022;
        const rIn = ring.r - ring.thickness * 0.44 + (rand() - 0.5) * 2.8;
        const rOut = ring.r + ring.thickness * 0.44 + (rand() - 0.5) * 2.8;
        const yRatio = 0.66;

        const pts: Array<[number, number]> = [
          [CX + Math.cos(a0) * rIn, CY + 6 + Math.sin(a0) * rIn * yRatio],
          [CX + Math.cos(a0) * rOut, CY + 6 + Math.sin(a0) * rOut * yRatio],
          [CX + Math.cos(a1) * rOut, CY + 6 + Math.sin(a1) * rOut * yRatio],
          [CX + Math.cos(a1) * rIn, CY + 6 + Math.sin(a1) * rIn * yRatio],
        ];

        const warmth = Math.max(0, 1 - ring.r / 240);
        const baseColor = stoneTones[Math.floor(rand() * stoneTones.length)];

        drawRoundedPoly(ctx, pts, 3.2);
        ctx.fillStyle = baseColor;
        ctx.fill();

        // Warm ember tint ONLY on inner stones near the bonfire
        if (warmth > 0.05) {
          ctx.fillStyle = `rgba(210, 118, 46, ${warmth * 0.28})`;
          ctx.fill();
        }

        // Subtle stone crack on occasional flagstones
        if (rand() < 0.22) {
          const midX = (pts[0][0] + pts[2][0]) * 0.5;
          const midY = (pts[0][1] + pts[2][1]) * 0.5;
          ctx.strokeStyle = "rgba(12, 10, 14, 0.5)";
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(midX - 4, midY - 2);
          ctx.lineTo(midX + 1, midY + 1);
          ctx.lineTo(midX + 5, midY - 1);
          ctx.stroke();
        }

        // Subtle worn bevel edge
        ctx.strokeStyle = "rgba(210, 198, 184, 0.09)";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Deep dark mortar outline
        ctx.strokeStyle = "rgba(14, 11, 16, 0.85)";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    });

    // 6. Dark damp moss & dirt patches creeping into outer stone seams
    for (let i = 0; i < 70; i += 1) {
      const a = rand() * Math.PI * 2;
      const d = 170 + rand() * 180;
      const mx = CX + Math.cos(a) * d;
      const my = CY + 6 + Math.sin(a) * d * 0.66;
      ctx.fillStyle = "rgba(32, 46, 36, 0.45)";
      ctx.beginPath();
      ctx.ellipse(mx, my, 4 + rand() * 6, 2 + rand() * 3, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Tarnished carved bronze Ritual Circle inlaid in the flagstones
    ctx.save();
    ctx.translate(CX, CY + 6);
    const compassRX = 205;
    const compassRY = 135;
    ctx.strokeStyle = "rgba(12, 9, 14, 0.85)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, compassRX, compassRY, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(154, 118, 66, 0.36)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, compassRX, compassRY, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(154, 118, 66, 0.18)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, compassRX - 16, compassRY - 10, 0, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const rx = Math.cos(a) * compassRX;
      const ry = Math.sin(a) * compassRY;
      const major = i % 3 === 0;
      ctx.fillStyle = "#2b2523";
      ctx.strokeStyle = "rgba(168, 128, 72, 0.45)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(rx, ry, major ? 9.5 : 6, major ? 6 : 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 8. Dark dead weeds, fallen twigs & pebbles (NO bright wildflowers!)
    for (let i = 0; i < 240; i += 1) {
      const px = rand() * w;
      const py = rand() * h;
      const normDist = Math.hypot((px - CX) / (plazaRX - 10), (py - CY) / (plazaRY - 10));
      if (normDist < 0.94) continue;

      if (rand() < 0.62) {
        // Withered dark nocturnal grass blades
        const scale = 0.7 + rand() * 0.65;
        const tint = rand() > 0.5 ? "#26332b" : "#1e2722";
        ctx.save();
        ctx.translate(px, py);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        for (const [bx, by] of [
          [-4.5 * scale, -6 * scale],
          [0.5, -8.5 * scale],
          [5 * scale, -5.5 * scale],
        ]) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(bx * 0.4, by * 0.55, bx, by);
          ctx.stroke();
        }
        ctx.strokeStyle = tint;
        ctx.lineWidth = 1.2;
        for (const [bx, by] of [
          [-4.5 * scale, -6 * scale],
          [0.5, -8.5 * scale],
          [5 * scale, -5.5 * scale],
        ]) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(bx * 0.4, by * 0.55, bx, by);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        // Damp pebble or fallen dead twig
        if (rand() < 0.55) {
          ctx.fillStyle = "#363335";
          ctx.strokeStyle = "rgba(10, 8, 14, 0.7)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(px, py, 2.5 + rand() * 3.5, 1.5 + rand() * 2, rand(), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.strokeStyle = "#261e1a";
          ctx.lineWidth = 1.4;
          const ang = rand() * Math.PI;
          ctx.beginPath();
          ctx.moveTo(px - Math.cos(ang) * 6, py - Math.sin(ang) * 4);
          ctx.lineTo(px + Math.cos(ang) * 6, py + Math.sin(ang) * 4);
          ctx.stroke();
        }
      }
    }

    // 9. Subtle tactile stone/earth grit grain
    for (let i = 0; i < 1800; i += 1) {
      const gx = rand() * w;
      const gy = rand() * h;
      ctx.fillStyle = rand() > 0.5 ? "rgba(220, 200, 180, 0.028)" : "rgba(4, 3, 8, 0.08)";
      ctx.fillRect(gx, gy, 2, 2);
    }
  });

  const groundSprite = new Sprite(groundTex);
  groundSprite.width = VILLAGE_WORLD.WIDTH;
  groundSprite.height = VILLAGE_WORLD.HEIGHT;
  root.addChild(groundSprite);

  // Faint tarnished-gold pulse along the carved ritual circle
  const runeGlow = new Graphics();
  runeGlow
    .ellipse(CX, CY + 6, 205, 135)
    .stroke({ width: 2.2, color: 0xc99342, alpha: 0.55 })
    .ellipse(CX, CY + 6, 189, 125)
    .stroke({ width: 1.2, color: 0xd9a85a, alpha: 0.3 });
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    runeGlow
      .circle(CX + Math.cos(a) * 205, CY + 6 + Math.sin(a) * 135, i % 3 === 0 ? 3.5 : 2)
      .fill({ color: 0xdeaa58, alpha: 0.75 });
  }
  runeGlow.blendMode = "add";
  runeGlow.alpha = 0.14;
  root.addChild(runeGlow);

  return { root, runeGlow };
};
