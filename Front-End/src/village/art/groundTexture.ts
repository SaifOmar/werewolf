import { Container, Graphics, Sprite } from "pixi.js";
import { VILLAGE_WORLD } from "@werewolf/shared";
import { bakeCanvasTexture, createNoise2D, createRandom, fbm2D, INK } from "./prng";

const CX = VILLAGE_WORLD.CENTER_X;
const CY = VILLAGE_WORLD.CENTER_Y;
const RX = VILLAGE_WORLD.WALK_RADIUS_X;
const RY = VILLAGE_WORLD.WALK_RADIUS_Y;

const drawRoundedPoly = (ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, radius = 4): void => {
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
  // Outer grassy dirt edge
  ctx.strokeStyle = "rgba(38, 42, 34, 0.85)";
  ctx.lineWidth = width + 16;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();

  // Warm packed earth
  ctx.strokeStyle = "#4b3e33";
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();

  // Lighter worn center trail
  ctx.strokeStyle = "rgba(106, 88, 69, 0.58)";
  ctx.lineWidth = width * 0.52;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();

  // Stepping stones along path
  const steps = Math.floor(Math.hypot(x1 - x0, y1 - y0) / 26);
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const inv = 1 - t;
    const px = inv * inv * x0 + 2 * inv * t * cx + t * t * x1 + (random() - 0.5) * width * 0.38;
    const py = inv * inv * y0 + 2 * inv * t * cy + t * t * y1 + (random() - 0.5) * width * 0.25;
    const sw = 7 + random() * 8;
    const sh = 4 + random() * 4;
    const rot = (random() - 0.5) * 0.7;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.fillStyle = "rgba(18, 14, 22, 0.45)";
    ctx.beginPath();
    ctx.ellipse(1, 2, sw, sh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = random() > 0.4 ? "#675c54" : "#564d47";
    ctx.strokeStyle = "rgba(22, 17, 28, 0.7)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, sw, sh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(180, 165, 148, 0.22)";
    ctx.beginPath();
    ctx.ellipse(-sw * 0.22, -sh * 0.25, sw * 0.45, sh * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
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

  // Bake at 1.75x resolution (2100x1470) for crisp retina cobbles without slow startup
  const groundTex = bakeCanvasTexture(VILLAGE_WORLD.WIDTH, VILLAGE_WORLD.HEIGHT, 1.75, (ctx, w, h) => {
    const rand = createRandom(2026);
    const noise = createNoise2D(909);

    // 1. Deep lush twilight meadow base gradient
    const bgGrad = ctx.createRadialGradient(CX, CY, 80, CX, CY, 780);
    bgGrad.addColorStop(0, "#2b423a");
    bgGrad.addColorStop(0.5, "#1f3434");
    bgGrad.addColorStop(0.82, "#15252b");
    bgGrad.addColorStop(1, "#0d171e");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Painterly moss & grass patches across forest floor
    for (let i = 0; i < 480; i += 1) {
      const px = rand() * w;
      const py = rand() * h;
      const n = fbm2D(noise, px * 0.008, py * 0.008, 3);
      const r = 18 + rand() * 54;
      const color =
        n > 0.6
          ? "rgba(62, 92, 71, 0.26)"
          : n > 0.42
            ? "rgba(38, 66, 58, 0.28)"
            : "rgba(18, 30, 42, 0.32)";
      const g = ctx.createRadialGradient(px, py, 2, px, py, r);
      g.addColorStop(0, color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, r, r * 0.68, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Organic clearing earth border (slightly wobbly oval, NOT a sterile math circle)
    const clearingPts: Array<[number, number]> = [];
    const segs = 48;
    for (let i = 0; i < segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      const wobble = 1 + (fbm2D(noise, Math.cos(a) * 2.4 + 4, Math.sin(a) * 2.4 + 4, 2) - 0.5) * 0.12;
      clearingPts.push([CX + Math.cos(a) * (RX + 38) * wobble, CY + Math.sin(a) * (RY + 32) * wobble]);
    }
    ctx.save();
    drawRoundedPoly(ctx, clearingPts, 28);
    const earthGrad = ctx.createRadialGradient(CX, CY, 60, CX, CY, RX + 60);
    earthGrad.addColorStop(0, "#5c4a3a");
    earthGrad.addColorStop(0.65, "#46392f");
    earthGrad.addColorStop(0.92, "#352d28");
    earthGrad.addColorStop(1, "#252926");
    ctx.fillStyle = earthGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(25, 36, 30, 0.7)";
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.restore();

    // 4. Winding organic footpaths to all 4 landmarks + 4 cottages
    drawDirtPath(ctx, CX, CY - 140, CX - 18, CY - 235, 600, 145, 42, rand); // North -> Wolf Den
    drawDirtPath(ctx, CX - 190, CY, CX - 310, CY + 12, 185, 420, 40, rand); // West -> Mason Lodge
    drawDirtPath(ctx, CX + 190, CY, CX + 315, CY - 10, 1015, 420, 40, rand); // East -> Shadow Woods
    drawDirtPath(ctx, CX, CY + 140, CX + 14, CY + 230, 600, 710, 42, rand); // South -> Omen Shrine & Gate
    drawDirtPath(ctx, CX - 135, CY - 95, CX - 245, CY - 155, 290, 210, 30, rand); // NW -> Tavern
    drawDirtPath(ctx, CX + 135, CY - 95, CX + 240, CY - 155, 910, 205, 30, rand); // NE -> Chapel
    drawDirtPath(ctx, CX - 135, CY + 95, CX - 250, CY + 150, 285, 625, 30, rand); // SW -> Apothecary
    drawDirtPath(ctx, CX + 135, CY + 95, CX + 250, CY + 150, 915, 620, 30, rand); // SE -> Smithy

    // 5. Hand-laid concentric Cobblestone Village Square (inner plaza!)
    const plazaRX = 345;
    const plazaRY = 228;

    // Mortar bed under cobblestones
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(CX, CY + 6, plazaRX + 14, plazaRY + 10, 0, 0, Math.PI * 2);
    const mortarGrad = ctx.createRadialGradient(CX, CY + 6, 30, CX, CY + 6, plazaRX + 20);
    mortarGrad.addColorStop(0, "#2f241f");
    mortarGrad.addColorStop(0.65, "#262022");
    mortarGrad.addColorStop(1, "rgba(38, 32, 34, 0)");
    ctx.fillStyle = mortarGrad;
    ctx.fill();
    ctx.restore();

    // Concentric rings of individually shaded rounded flagstones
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

    const stoneTones = ["#6e6158", "#615650", "#7b6c5f", "#584f4c", "#746252", "#685c57"];

    rings.forEach((ring, ringIdx) => {
      const phaseOffset = (ringIdx % 2) * (Math.PI / ring.count);
      const isOuter = ringIdx >= rings.length - 2;
      for (let i = 0; i < ring.count; i += 1) {
        // Leave organic gaps on outer 2 rings so cobbles feather naturally into earth/grass
        if (isOuter && rand() < (ringIdx === rings.length - 1 ? 0.34 : 0.14)) continue;

        const a0 = phaseOffset + (i / ring.count) * Math.PI * 2 + (rand() - 0.5) * 0.025;
        const a1 = phaseOffset + ((i + 1) / ring.count) * Math.PI * 2 - 0.032 + (rand() - 0.5) * 0.02;
        const rIn = ring.r - ring.thickness * 0.44 + (rand() - 0.5) * 2.5;
        const rOut = ring.r + ring.thickness * 0.44 + (rand() - 0.5) * 2.5;
        const yRatio = 0.66;

        const pts: Array<[number, number]> = [
          [CX + Math.cos(a0) * rIn, CY + 6 + Math.sin(a0) * rIn * yRatio],
          [CX + Math.cos(a0) * rOut, CY + 6 + Math.sin(a0) * rOut * yRatio],
          [CX + Math.cos(a1) * rOut, CY + 6 + Math.sin(a1) * rOut * yRatio],
          [CX + Math.cos(a1) * rIn, CY + 6 + Math.sin(a1) * rIn * yRatio],
        ];

        // Warm tint closer to central hearth
        const warmth = Math.max(0, 1 - ring.r / 280);
        const baseColor = stoneTones[Math.floor(rand() * stoneTones.length)];

        drawRoundedPoly(ctx, pts, 3.8);
        ctx.fillStyle = baseColor;
        ctx.fill();

        if (warmth > 0.05) {
          ctx.fillStyle = `rgba(222, 148, 76, ${warmth * 0.24})`;
          ctx.fill();
        }

        // Subtle cool moonlight on outer northern edge
        if (Math.sin((a0 + a1) * 0.5) < -0.2 && ring.r > 180) {
          ctx.fillStyle = "rgba(115, 148, 195, 0.11)";
          ctx.fill();
        }

        // Top bevel highlight
        ctx.strokeStyle = "rgba(236, 220, 198, 0.14)";
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // Dark mortar outline
        ctx.strokeStyle = "rgba(22, 16, 26, 0.72)";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    });

    // 6. Mossy cracks & crevices between outer stones
    for (let i = 0; i < 65; i += 1) {
      const a = rand() * Math.PI * 2;
      const d = 150 + rand() * 195;
      const mx = CX + Math.cos(a) * d;
      const my = CY + 6 + Math.sin(a) * d * 0.66;
      ctx.fillStyle = "rgba(52, 86, 62, 0.45)";
      ctx.beginPath();
      ctx.ellipse(mx, my, 4 + rand() * 6, 2 + rand() * 3, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Carved stone Ritual Sun-Moon Compass inlaid around the clearing
    ctx.save();
    ctx.translate(CX, CY + 6);
    const compassRX = 205;
    const compassRY = 135;
    // Recessed carved stone groove
    ctx.strokeStyle = "rgba(24, 18, 28, 0.75)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, compassRX, compassRY, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(182, 146, 86, 0.42)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, compassRX, compassRY, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(182, 146, 86, 0.25)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, compassRX - 16, compassRY - 10, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 12 carved rune medallions around the compass (one per max player!)
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const rx = Math.cos(a) * compassRX;
      const ry = Math.sin(a) * compassRY;
      const major = i % 3 === 0;
      ctx.fillStyle = "#3c322d";
      ctx.strokeStyle = "rgba(218, 178, 98, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(rx, ry, major ? 10 : 6.5, major ? 6.5 : 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 8. Fine textured earth/pebble scatter & stylized grass tufts around clearing rim & meadow
    for (let i = 0; i < 320; i += 1) {
      const px = rand() * w;
      const py = rand() * h;
      const normDist = Math.hypot((px - CX) / (plazaRX - 10), (py - CY) / (plazaRY - 10));
      if (normDist < 0.92) continue;

      if (rand() < 0.72) {
        // Stylized 3-blade grass tuft (Cult of the Lamb / Don't Starve feel)
        const scale = 0.75 + rand() * 0.7;
        const tint = rand() > 0.4 ? "#355947" : "#29483b";
        ctx.save();
        ctx.translate(px, py);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        for (const [bx, by] of [
          [-5 * scale, -7 * scale],
          [0, -10 * scale],
          [5 * scale, -6.5 * scale],
        ]) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(bx * 0.4, by * 0.6, bx, by);
          ctx.stroke();
        }
        ctx.strokeStyle = tint;
        ctx.lineWidth = 1.5;
        for (const [bx, by] of [
          [-5 * scale, -7 * scale],
          [0, -10 * scale],
          [5 * scale, -6.5 * scale],
        ]) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(bx * 0.4, by * 0.6, bx, by);
          ctx.stroke();
        }
        // Occasional tiny twilight wildflower dot
        if (rand() < 0.16) {
          ctx.fillStyle = rand() > 0.5 ? "#e9d48b" : "#9dc7f5";
          ctx.beginPath();
          ctx.arc((rand() - 0.5) * 8, -7 * scale, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else {
        // Small ground pebble
        ctx.fillStyle = "#524c4a";
        ctx.strokeStyle = "rgba(18, 13, 26, 0.6)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(px, py, 2.5 + rand() * 3.5, 1.6 + rand() * 2, rand(), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 9. Subtle organic grain overlay across the whole ground so nothing feels flat plastic
    for (let i = 0; i < 1600; i += 1) {
      const gx = rand() * w;
      const gy = rand() * h;
      ctx.fillStyle = rand() > 0.5 ? "rgba(255, 240, 215, 0.035)" : "rgba(8, 6, 14, 0.06)";
      ctx.fillRect(gx, gy, 2, 2);
    }
  });

  const groundSprite = new Sprite(groundTex);
  groundSprite.width = VILLAGE_WORLD.WIDTH;
  groundSprite.height = VILLAGE_WORLD.HEIGHT;
  root.addChild(groundSprite);

  // Subtle animated golden rune pulse over the carved stone compass
  const runeGlow = new Graphics();
  runeGlow
    .ellipse(CX, CY + 6, 205, 135)
    .stroke({ width: 3, color: 0xf4c762, alpha: 0.7 })
    .ellipse(CX, CY + 6, 189, 125)
    .stroke({ width: 1.5, color: 0xffdf94, alpha: 0.4 });
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    runeGlow
      .circle(CX + Math.cos(a) * 205, CY + 6 + Math.sin(a) * 135, i % 3 === 0 ? 4.5 : 2.6)
      .fill({ color: 0xffe296, alpha: 0.85 });
  }
  runeGlow.blendMode = "add";
  runeGlow.alpha = 0.25;
  root.addChild(runeGlow);

  return { root, runeGlow };
};
