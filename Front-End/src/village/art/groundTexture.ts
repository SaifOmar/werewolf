import { Container, Graphics, Sprite } from "pixi.js";
import { VILLAGE_WORLD } from "@werewolf/shared";
import { bakeCanvasTexture, createNoise2D, createRandom, fbm2D, INK } from "./prng";

const CX = VILLAGE_WORLD.CENTER_X;
const CY = VILLAGE_WORLD.CENTER_Y;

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
    const r = Math.min(radius, len1 * 0.42, len2 * 0.42);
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

/** Irregular dark rainwater puddle catching pale silver-blue moonlight reflection */
const drawMoonlitPuddle = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot: number,
  rand: () => number,
): void => {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  const pts: Array<[number, number]> = [];
  const count = 10;
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const wobble = 0.78 + rand() * 0.42;
    pts.push([Math.cos(a) * rx * wobble, Math.sin(a) * ry * wobble]);
  }

  // Damp dark mud rim around puddle
  drawRoundedPoly(ctx, pts.map(([px, py]) => [px * 1.14, py * 1.18]), 10);
  ctx.fillStyle = "rgba(12, 16, 22, 0.55)";
  ctx.fill();

  // Reflective dark water pool with indirect silver-blue moonlight sheen!
  drawRoundedPoly(ctx, pts, 9);
  const wg = ctx.createLinearGradient(-rx, -ry, rx, ry);
  wg.addColorStop(0, "#7592b0");
  wg.addColorStop(0.45, "#465e78");
  wg.addColorStop(1, "#223042");
  ctx.fillStyle = wg;
  ctx.fill();

  // Blurred pale moonlight sky reflection streak inside the water
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "rgba(190, 214, 238, 0.42)";
  ctx.beginPath();
  ctx.ellipse(-rx * 0.16, -ry * 0.14, rx * 0.55, ry * 0.34, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(222, 238, 252, 0.34)";
  ctx.beginPath();
  ctx.ellipse(-rx * 0.28, -ry * 0.22, rx * 0.26, ry * 0.14, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Crisp dark waterline edge
  drawRoundedPoly(ctx, pts, 9);
  ctx.strokeStyle = "#11161f";
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.restore();
};

/** Scattered bleached bones & rib fragments near Wolf Den (touch of horror!) */
const drawBonesScatter = (ctx: CanvasRenderingContext2D, cx: number, cy: number): void => {
  ctx.save();
  const drawBone = (x: number, y: number, len: number, rot: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = "rgba(8, 10, 14, 0.5)";
    ctx.fillRect(-len / 2 + 1, 1, len, 3.5);

    ctx.fillStyle = "#9da7b3";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-len / 2, -1.5, len, 3, 1.2);
    ctx.fill();
    ctx.stroke();

    for (const ex of [-len / 2, len / 2]) {
      ctx.beginPath();
      ctx.arc(ex, -1.6, 2.2, 0, Math.PI * 2);
      ctx.arc(ex, 1.6, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  };

  drawBone(cx - 26, cy + 12, 18, 0.32);
  drawBone(cx + 22, cy + 18, 15, -0.45);
  drawBone(cx - 6, cy + 25, 14, 0.12);
  drawBone(cx + 38, cy + 8, 12, 0.78);

  // Small weathered skull half-buried in dirt
  ctx.fillStyle = "#a3aeb8";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(cx - 38, cy + 20, 6, 5, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#10141c";
  ctx.beginPath();
  ctx.arc(cx - 40, cy + 20, 1.4, 0, Math.PI * 2);
  ctx.arc(cx - 36, cy + 20.5, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

export interface GroundVisual {
  root: Container;
  runeGlow: Graphics;
  update: (elapsedSec: number) => void;
}

export const buildTexturedGround = (): GroundVisual => {
  const root = new Container();

  // Puddle coordinates reused for live subtle water ripples!
  const puddleDefs: Array<[number, number, number, number, number]> = [
    [255, 295, 36, 15, -0.14],
    [170, 385, 34, 14, 0.12],
    [985, 355, 38, 16, -0.1],
    [965, 535, 34, 15, 0.16],
    [135, 625, 30, 13, -0.08],
    [925, 195, 28, 11, 0.08],
  ];

  const groundTex = bakeCanvasTexture(VILLAGE_WORLD.WIDTH, VILLAGE_WORLD.HEIGHT, 1.75, (ctx, w, h) => {
    const rand = createRandom(2029);
    const noise = createNoise2D(417);

    // 1. Readable cool nocturnal dark earth & slate-moss ground (NO snow, NO pure black!)
    const bgGrad = ctx.createRadialGradient(CX, CY, 120, CX, CY, 790);
    bgGrad.addColorStop(0, "#2f3842");
    bgGrad.addColorStop(0.55, "#242e36");
    bgGrad.addColorStop(0.85, "#1b242c");
    bgGrad.addColorStop(1, "#131921");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Painterly dark moss, damp earth & slate variations (calm broad shapes!)
    for (let i = 0; i < 320; i += 1) {
      const px = rand() * w;
      const py = rand() * h;
      const n = fbm2D(noise, px * 0.007, py * 0.007, 3);
      const r = 28 + rand() * 68;
      const color =
        n > 0.6
          ? "rgba(48, 66, 60, 0.24)"
          : n > 0.42
            ? "rgba(32, 42, 54, 0.28)"
            : "rgba(18, 24, 32, 0.3)";
      const g = ctx.createRadialGradient(px, py, 4, px, py, r);
      g.addColorStop(0, color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, r, r * 0.65, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Organic damp dirt paths leading outward to the 5 perimeter buildings & landmarks
    const drawSoftPath = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, width: number) => {
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(22, 27, 34, 0.72)";
      ctx.lineWidth = width + 14;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.stroke();

      ctx.strokeStyle = "#31353b";
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.stroke();
      ctx.restore();
    };
    drawSoftPath(CX, CY - 150, CX - 10, CY - 230, 600, 155, 44);
    drawSoftPath(CX - 220, CY - 80, CX - 320, CY - 140, 210, 210, 32);
    drawSoftPath(CX + 220, CY - 80, CX + 340, CY - 130, 1005, 225, 32);
    drawSoftPath(CX - 260, CY + 10, CX - 390, CY + 20, 120, 425, 32);
    drawSoftPath(CX - 210, CY + 120, CX - 330, CY + 190, 200, 675, 32);
    drawSoftPath(CX + 210, CY + 120, CX + 330, CY + 185, 995, 665, 32);

    // 4. WIDE, AIRY IRREGULAR WET-SLATE COBBLESTONE PLAZA (~60% of clearing!)
    // Built from large, worn, hand-fitted irregular flagstones (Turn 2 style — NO tiny uniform bricks!)
    const plazaRX = 405;
    const plazaRY = 258;

    // Dark recessed mortar & damp earth bed under the plaza
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(CX, CY + 8, plazaRX + 12, plazaRY + 8, 0, 0, Math.PI * 2);
    const mortarGrad = ctx.createRadialGradient(CX, CY + 8, 40, CX, CY + 8, plazaRX + 22);
    mortarGrad.addColorStop(0, "#1d1a1e");
    mortarGrad.addColorStop(0.7, "#181d26");
    mortarGrad.addColorStop(1, "rgba(24, 29, 38, 0)");
    ctx.fillStyle = mortarGrad;
    ctx.fill();
    ctx.restore();

    // Large worn radial flagstones with organic breaks along outer rings!
    const rings = [
      { r: 66, count: 10, thick: 40 },
      { r: 109, count: 14, thick: 44 },
      { r: 156, count: 18, thick: 46 },
      { r: 206, count: 22, thick: 48 },
      { r: 258, count: 26, thick: 48 },
      { r: 310, count: 30, thick: 46 },
      { r: 360, count: 28, thick: 42 },
    ];

    const coolStones = ["#4a5564", "#414c5a", "#525e6e", "#3b4553", "#485260"];

    rings.forEach((ring, rIdx) => {
      const offset = (rIdx % 2) * (Math.PI / ring.count) + (rand() - 0.5) * 0.12;
      const isOuter = rIdx >= rings.length - 2;
      let cursor = 0;

      while (cursor < ring.count) {
        // Variable flagstone widths (1x or 1.4x) so it feels genuinely irregular & hand-laid!
        const span = rand() < 0.3 ? 1.35 : 0.96;
        const nextCursor = Math.min(ring.count, cursor + span);

        if (isOuter && rand() < (rIdx === rings.length - 1 ? 0.36 : 0.15)) {
          cursor = nextCursor;
          continue;
        }

        const a0 = offset + (cursor / ring.count) * Math.PI * 2 + 0.015;
        const a1 = offset + (nextCursor / ring.count) * Math.PI * 2 - 0.018;
        const rIn = ring.r - ring.thick * 0.45 + (rand() - 0.5) * 4;
        const rOut = ring.r + ring.thick * 0.45 + (rand() - 0.5) * 4;
        const yRatio = 0.64;

        const pts: Array<[number, number]> = [
          [CX + Math.cos(a0) * rIn, CY + 8 + Math.sin(a0) * rIn * yRatio],
          [CX + Math.cos(a0) * rOut, CY + 8 + Math.sin(a0) * rOut * yRatio],
          [CX + Math.cos(a1) * rOut, CY + 8 + Math.sin(a1) * rOut * yRatio],
          [CX + Math.cos(a1) * rIn, CY + 8 + Math.sin(a1) * rIn * yRatio],
        ];

        const baseColor = coolStones[Math.floor(rand() * coolStones.length)];
        const fireWarmth = Math.max(0, 1 - ring.r / 230);

        drawRoundedPoly(ctx, pts, 4.5);
        ctx.fillStyle = baseColor;
        ctx.fill();

        // Warm ember bounce near central campfire
        if (fireWarmth > 0.04) {
          ctx.fillStyle = `rgba(218, 128, 56, ${fireWarmth * 0.32})`;
          ctx.fill();
        }

        // Cool wet silver-blue moonlight sheen on top-left face of stones!
        const midAngle = (a0 + a1) * 0.5;
        const moonCatch = Math.max(0, -Math.cos(midAngle) * 0.5 - Math.sin(midAngle) * 0.5);
        if (moonCatch > 0.1 || rand() < 0.25) {
          ctx.fillStyle = `rgba(148, 182, 214, ${0.07 + moonCatch * 0.12})`;
          ctx.fill();
        }

        // Crisp upper-left wet highlight rim
        ctx.strokeStyle = "rgba(168, 198, 224, 0.16)";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Deep dark recessed mortar outline
        ctx.strokeStyle = "#12161f";
        ctx.lineWidth = 2.0;
        ctx.stroke();

        cursor = nextCursor;
      }
    });

    // 5. Recessed Carved Stone Ritual Ring (tarnished bronze inlay around campfire!)
    ctx.save();
    ctx.translate(CX, CY + 10);
    const rx1 = 128;
    const ry1 = 82;
    const rx2 = 104;
    const ry2 = 66;

    ctx.strokeStyle = "#11151d";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx1, ry1, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(176, 134, 72, 0.52)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx1, ry1, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(176, 134, 72, 0.34)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx2, ry2, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Radial arcane spoke divisions between the two rings
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rx2, Math.sin(a) * ry2);
      ctx.lineTo(Math.cos(a) * rx1, Math.sin(a) * ry1);
      ctx.stroke();
    }
    ctx.restore();

    // 6. Dark Rainwater Puddles catching indirect silver-blue moonlight reflections!
    for (const [px, py, prx, pry, rot] of puddleDefs) {
      drawMoonlitPuddle(ctx, px, py, prx, pry, rot, rand);
    }

    // 7. Horror Touch: Bleached bones & skull scattered at the Wolf Den threshold!
    drawBonesScatter(ctx, 600, 174);

    // 8. Dark moss tufts & sharp withered grass clusters along outer cobble edges
    for (let i = 0; i < 190; i += 1) {
      const px = rand() * w;
      const py = rand() * h;
      const normDist = Math.hypot((px - CX) / (plazaRX - 25), (py - CY) / (plazaRY - 20));
      if (normDist < 0.92) continue;

      if (rand() < 0.65) {
        const sc = 0.75 + rand() * 0.65;
        ctx.save();
        ctx.translate(px, py);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        for (const [bx, by] of [
          [-5 * sc, -6.5 * sc],
          [0, -9 * sc],
          [5 * sc, -6 * sc],
        ]) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(bx * 0.4, by * 0.5, bx, by);
          ctx.stroke();
        }
        ctx.strokeStyle = rand() > 0.5 ? "#30423b" : "#253430";
        ctx.lineWidth = 1.2;
        for (const [bx, by] of [
          [-5 * sc, -6.5 * sc],
          [0, -9 * sc],
          [5 * sc, -6 * sc],
        ]) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(bx * 0.4, by * 0.5, bx, by);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        // Small damp pebble
        ctx.fillStyle = "#3f4a57";
        ctx.strokeStyle = "#12161f";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(px, py, 3 + rand() * 4, 1.8 + rand() * 2.2, rand(), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  });

  const groundSprite = new Sprite(groundTex);
  groundSprite.width = VILLAGE_WORLD.WIDTH;
  groundSprite.height = VILLAGE_WORLD.HEIGHT;
  root.addChild(groundSprite);

  // Subtle animated puddle rain-drop ripples catching moonlight!
  const puddleRipples = puddleDefs.map(([px, py], idx) => {
    const g = new Graphics();
    g.position.set(px, py);
    g.blendMode = "add";
    root.addChild(g);
    return { g, phase: idx * 0.37 };
  });

  // Faint warm bronze shimmer along the inner carved ritual ring
  const runeGlow = new Graphics();
  runeGlow
    .ellipse(CX, CY + 10, 128, 82)
    .stroke({ width: 2.2, color: 0xd99c48, alpha: 0.5 })
    .ellipse(CX, CY + 10, 104, 66)
    .stroke({ width: 1.2, color: 0xe8b462, alpha: 0.3 });
  runeGlow.blendMode = "add";
  runeGlow.alpha = 0.18;
  root.addChild(runeGlow);

  const update = (elapsedSec: number): void => {
    puddleRipples.forEach((r) => {
      const t = (elapsedSec * 0.28 + r.phase) % 1;
      const rad = 3 + t * 14;
      r.g.clear();
      if (t < 0.72) {
        const a = Math.sin((t / 0.72) * Math.PI) * 0.28;
        r.g.ellipse(0, 0, rad, rad * 0.44).stroke({ width: 1.2, color: 0xb4d2ed, alpha: a });
      }
    });
  };

  return { root, runeGlow, update };
};
