import { Container, Graphics, Sprite, type Texture } from "pixi.js";
import { VILLAGE_WORLD } from "@werewolf/shared";
import { bakeCanvasTexture, createRandom, INK, lerp } from "./prng";

export interface WorldLightSource {
  x: number;
  y: number;
  radius: number;
  color: string; // CSS hex like "#ffb85c"
  intensity: number;
  flicker?: number;
  phase?: number;
  kind?: "fire" | "window" | "lamp" | "shrine" | "forge";
}

export interface WorldProp {
  node: Container;
  sortY: number;
  update?: (elapsedSec: number, deltaSec: number, dayT: number, nightT: number) => void;
}

export interface WorldPropsResult {
  props: WorldProp[];
  lights: WorldLightSource[];
  chimneys: Array<{ x: number; y: number }>;
}

const CX = VILLAGE_WORLD.CENTER_X;
const CY = VILLAGE_WORLD.CENTER_Y;

// ===== HELPER DRAWING PRIMITIVES (IN CANVAS2D) =====

const drawShingledRoof = (
  ctx: CanvasRenderingContext2D,
  leftX: number,
  rightX: number,
  topY: number,
  eaveY: number,
  peakX: number,
  baseColor: string,
  lightSideColor: string,
  rimColor: string,
): void => {
  // Base roof silhouette
  ctx.beginPath();
  ctx.moveTo(leftX, eaveY);
  ctx.lineTo(peakX, topY);
  ctx.lineTo(rightX, eaveY);
  ctx.lineTo(rightX - 4, eaveY + 6);
  ctx.lineTo(leftX + 4, eaveY + 6);
  ctx.closePath();
  ctx.fillStyle = baseColor;
  ctx.fill();

  // Left moonlit slope
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(leftX, eaveY + 6);
  ctx.lineTo(peakX, topY);
  ctx.lineTo(peakX, eaveY + 6);
  ctx.closePath();
  ctx.fillStyle = lightSideColor;
  ctx.fill();

  // Shingle rows (scalloped lines)
  const rows = 5;
  ctx.strokeStyle = "rgba(14, 10, 22, 0.42)";
  ctx.lineWidth = 1.4;
  for (let r = 1; r < rows; r += 1) {
    const t = r / rows;
    const ry = lerp(topY + 6, eaveY - 2, t);
    const xL = lerp(peakX, leftX, t);
    const xR = lerp(peakX, rightX, t);
    ctx.beginPath();
    const step = 11;
    for (let sx = xL; sx < xR; sx += step) {
      ctx.moveTo(sx, ry);
      ctx.quadraticCurveTo(sx + step * 0.5, ry + 5, Math.min(sx + step, xR), ry);
    }
    ctx.stroke();
  }

  // Moonlit ridge highlight along left slope
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(leftX + 4, eaveY - 1);
  ctx.lineTo(peakX, topY + 2);
  ctx.stroke();
  ctx.restore();

  // Crisp ink outline
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(leftX, eaveY);
  ctx.lineTo(peakX, topY);
  ctx.lineTo(rightX, eaveY);
  ctx.lineTo(rightX - 4, eaveY + 6);
  ctx.lineTo(leftX + 4, eaveY + 6);
  ctx.closePath();
  ctx.stroke();
};

const drawGlowingWindow = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  glowCore = "#ffe184",
  glowEdge = "#e88b2e",
  arched = false,
): void => {
  ctx.save();
  // Warm outdoor spill on wall
  const spill = ctx.createRadialGradient(x + w / 2, y + h / 2, 2, x + w / 2, y + h / 2, Math.max(w, h) * 1.45);
  spill.addColorStop(0, "rgba(255, 195, 92, 0.38)");
  spill.addColorStop(1, "rgba(255, 145, 42, 0)");
  ctx.fillStyle = spill;
  ctx.fillRect(x - w, y - h, w * 3, h * 3);

  // Outer timber frame
  const path = () => {
    ctx.beginPath();
    if (arched) {
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + w / 2);
      ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
    } else {
      ctx.roundRect(x, y, w, h, 2.5);
    }
  };

  path();
  const wg = ctx.createLinearGradient(x, y, x, y + h);
  wg.addColorStop(0, glowCore);
  wg.addColorStop(1, glowEdge);
  ctx.fillStyle = wg;
  ctx.fill();

  // Mullions
  ctx.strokeStyle = "#2b1d17";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 1);
  ctx.lineTo(x + w / 2, y + h - 1);
  ctx.moveTo(x + 1, y + h * 0.54);
  ctx.lineTo(x + w - 1, y + h * 0.54);
  ctx.stroke();

  // Frame border
  path();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Timber sill
  ctx.fillStyle = "#4d382a";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x - 2.5, y + h - 1, w + 5, 4, 1.5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

const drawWoodenDoor = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, arched = true): void => {
  ctx.save();
  ctx.beginPath();
  if (arched) {
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + w * 0.45);
    ctx.arc(x + w / 2, y + w * 0.45, w / 2, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  } else {
    ctx.roundRect(x, y, w, h, 3);
  }
  const dg = ctx.createLinearGradient(x, y, x + w, y);
  dg.addColorStop(0, "#4b3222");
  dg.addColorStop(0.55, "#3a2518");
  dg.addColorStop(1, "#2a1a12");
  ctx.fillStyle = dg;
  ctx.fill();

  // Plank lines
  ctx.strokeStyle = "rgba(18, 12, 16, 0.55)";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.35, y + 4);
  ctx.lineTo(x + w * 0.35, y + h);
  ctx.moveTo(x + w * 0.68, y + 4);
  ctx.lineTo(x + w * 0.68, y + h);
  ctx.stroke();

  // Iron hinge straps & brass knob
  ctx.fillStyle = "#1d1a24";
  ctx.fillRect(x + 1, y + h * 0.34, w * 0.45, 2.2);
  ctx.fillRect(x + 1, y + h * 0.72, w * 0.45, 2.2);
  ctx.fillStyle = "#f0c45a";
  ctx.beginPath();
  ctx.arc(x + w - 4.5, y + h * 0.58, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  if (arched) {
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + w * 0.45);
    ctx.arc(x + w / 2, y + w * 0.45, w / 2, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  } else {
    ctx.roundRect(x, y, w, h, 3);
  }
  ctx.stroke();
  ctx.restore();
};

const drawBarrel = (ctx: CanvasRenderingContext2D, cx: number, cy: number, s = 1): void => {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = "rgba(10, 8, 16, 0.42)";
  ctx.beginPath();
  ctx.ellipse(2, 6, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#6c4830";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-8, -11, 16, 17, 5);
  ctx.fill();
  ctx.stroke();

  // Iron hoops
  ctx.strokeStyle = "#2d2a36";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-7.5, -6);
  ctx.lineTo(7.5, -6);
  ctx.moveTo(-7.5, 1);
  ctx.lineTo(7.5, 1);
  ctx.stroke();

  // Top oval
  ctx.fillStyle = "#8a5e3d";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, -10.5, 7, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

// ===== 4 DISTINCT VILLAGE BUILDINGS =====

const createTavernTexture = (): Texture =>
  bakeCanvasTexture(220, 195, 2, (ctx) => {
    const cx = 110;
    const baseY = 166;

    // Ground drop shadow
    ctx.fillStyle = "rgba(10, 8, 18, 0.48)";
    ctx.beginPath();
    ctx.ellipse(cx + 4, baseY + 4, 88, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone chimney
    ctx.fillStyle = "#4d4652";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(cx + 36, baseY - 144, 22, 54, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#645c6b";
    ctx.beginPath();
    ctx.roundRect(cx + 33, baseY - 148, 28, 9, 2);
    ctx.fill();
    ctx.stroke();

    // Stone foundation
    ctx.fillStyle = "#544c54";
    ctx.beginPath();
    ctx.roundRect(cx - 72, baseY - 16, 144, 18, 3);
    ctx.fill();
    ctx.stroke();

    // Main plaster + half-timber walls (2-story)
    const wallGrad = ctx.createLinearGradient(cx - 70, baseY - 94, cx + 70, baseY - 14);
    wallGrad.addColorStop(0, "#b8a082");
    wallGrad.addColorStop(0.55, "#947c64");
    wallGrad.addColorStop(1, "#6d584b");
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 70, baseY - 92, 140, 78, 3);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Half-timber framing beams
    ctx.strokeStyle = "#3a261c";
    ctx.lineWidth = 5;
    ctx.beginPath();
    // horizontal floor beam
    ctx.moveTo(cx - 70, baseY - 52);
    ctx.lineTo(cx + 70, baseY - 52);
    // vertical posts
    for (const bx of [-68, -24, 24, 68]) {
      ctx.moveTo(cx + bx, baseY - 92);
      ctx.lineTo(cx + bx, baseY - 14);
    }
    // diagonal Tudor braces
    ctx.moveTo(cx - 68, baseY - 52);
    ctx.lineTo(cx - 46, baseY - 90);
    ctx.moveTo(cx + 68, baseY - 52);
    ctx.lineTo(cx + 46, baseY - 90);
    ctx.stroke();

    // Upper & lower glowing tavern windows
    drawGlowingWindow(ctx, cx - 56, baseY - 82, 22, 20);
    drawGlowingWindow(ctx, cx - 11, baseY - 82, 22, 20);
    drawGlowingWindow(ctx, cx + 34, baseY - 82, 22, 20);
    drawGlowingWindow(ctx, cx - 56, baseY - 42, 24, 20);
    drawGlowingWindow(ctx, cx + 32, baseY - 42, 24, 20);

    // Arched tavern door + cozy porch awning
    drawWoodenDoor(ctx, cx - 12, baseY - 44, 24, 44, true);

    // Steep layered shingled roof
    drawShingledRoof(ctx, cx - 86, cx + 86, baseY - 142, baseY - 86, cx, "#342742", "#473759", "#7f86b8");

    // Hanging tavern sign on left side (golden crescent mug!)
    ctx.strokeStyle = "#1c1722";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 70, baseY - 56);
    ctx.lineTo(cx - 94, baseY - 56);
    ctx.stroke();
    ctx.fillStyle = "#5c3b24";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 94, baseY - 50, 20, 18, 3);
    ctx.fill();
    ctx.stroke();
    // Crescent emblem on sign
    ctx.fillStyle = "#f4cb66";
    ctx.beginPath();
    ctx.arc(cx - 84, baseY - 41, 5, 0.3, Math.PI * 1.85);
    ctx.fill();

    // Barrels outside tavern
    drawBarrel(ctx, cx - 64, baseY - 2, 0.95);
    drawBarrel(ctx, cx + 62, baseY - 1, 0.88);
  });

const createChapelTexture = (): Texture =>
  bakeCanvasTexture(196, 215, 2, (ctx) => {
    const cx = 98;
    const baseY = 186;

    // Shadow
    ctx.fillStyle = "rgba(10, 8, 18, 0.46)";
    ctx.beginPath();
    ctx.ellipse(cx + 3, baseY + 4, 72, 19, 0, 0, Math.PI * 2);
    ctx.fill();

    // Bell tower spire rising behind roof
    ctx.fillStyle = "#76707d";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(cx - 18, baseY - 150, 36, 52, 2);
    ctx.fill();
    ctx.stroke();
    // Belfry glowing arch
    drawGlowingWindow(ctx, cx - 8, baseY - 140, 16, 20, "#ffe494", "#f09b38", true);
    // Pointed spire roof
    drawShingledRoof(ctx, cx - 25, cx + 25, baseY - 182, baseY - 148, cx, "#232d42", "#31415e", "#87a6cc");
    // Moon finial
    ctx.strokeStyle = "#f0c45a";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx, baseY - 182);
    ctx.lineTo(cx, baseY - 196);
    ctx.stroke();
    ctx.fillStyle = "#f0c45a";
    ctx.beginPath();
    ctx.arc(cx, baseY - 198, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Stone chapel body
    const wallGrad = ctx.createLinearGradient(cx - 56, baseY - 82, cx + 56, baseY);
    wallGrad.addColorStop(0, "#97919e");
    wallGrad.addColorStop(0.6, "#787282");
    wallGrad.addColorStop(1, "#575263");
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 56, baseY - 78, 112, 78, 3);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Stone brick accents
    ctx.fillStyle = "rgba(42, 37, 52, 0.35)";
    for (const [bx, by, bw] of [
      [-48, -68, 18],
      [28, -62, 20],
      [-44, -28, 16],
      [30, -24, 18],
    ]) {
      ctx.fillRect(cx + bx, baseY + by, bw, 7);
    }

    // Chapel roof
    drawShingledRoof(ctx, cx - 72, cx + 72, baseY - 122, baseY - 74, cx, "#263147", "#354663", "#8baad1");

    // Stained-glass rose window in gable
    ctx.save();
    const rg = ctx.createRadialGradient(cx, baseY - 94, 2, cx, baseY - 94, 15);
    rg.addColorStop(0, "#fff0a6");
    rg.addColorStop(0.55, "#f5a542");
    rg.addColorStop(1, "#a64c62");
    ctx.fillStyle = rg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, baseY - 94, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#2b1d28";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 10, baseY - 94);
    ctx.lineTo(cx + 10, baseY - 94);
    ctx.moveTo(cx, baseY - 104);
    ctx.lineTo(cx, baseY - 84);
    ctx.stroke();
    ctx.restore();

    // Arched chapel doors + side lancet windows
    drawWoodenDoor(ctx, cx - 14, baseY - 46, 28, 46, true);
    drawGlowingWindow(ctx, cx - 44, baseY - 52, 16, 28, "#ffe494", "#e5963e", true);
    drawGlowingWindow(ctx, cx + 28, baseY - 52, 16, 28, "#ffe494", "#e5963e", true);
  });

const createApothecaryTexture = (): Texture =>
  bakeCanvasTexture(196, 178, 2, (ctx) => {
    const cx = 98;
    const baseY = 152;

    // Shadow
    ctx.fillStyle = "rgba(10, 8, 18, 0.45)";
    ctx.beginPath();
    ctx.ellipse(cx + 2, baseY + 4, 72, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crooked chimney
    ctx.fillStyle = "#5c4d4a";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(cx - 46, baseY - 128, 18, 46, 3);
    ctx.fill();
    ctx.stroke();

    // Warm ochre-sage cottage walls
    const wallGrad = ctx.createLinearGradient(cx - 56, baseY - 68, cx + 56, baseY);
    wallGrad.addColorStop(0, "#a8987b");
    wallGrad.addColorStop(1, "#6c6252");
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 56, baseY - 66, 112, 66, 4);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Timber posts
    ctx.strokeStyle = "#3b2c20";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(cx - 54, baseY - 66);
    ctx.lineTo(cx - 54, baseY);
    ctx.moveTo(cx + 54, baseY - 66);
    ctx.lineTo(cx + 54, baseY);
    ctx.moveTo(cx - 56, baseY - 36);
    ctx.lineTo(cx + 56, baseY - 36);
    ctx.stroke();

    // Mossy green-teal pitched roof
    drawShingledRoof(ctx, cx - 72, cx + 72, baseY - 120, baseY - 62, cx - 4, "#23403c", "#2f5750", "#76b09f");

    // Glowing emerald-amber potion window + warm window
    drawGlowingWindow(ctx, cx - 44, baseY - 46, 22, 22, "#9cffd4", "#34b88d", false);
    drawGlowingWindow(ctx, cx + 22, baseY - 46, 22, 22, "#ffe38c", "#e89235", false);
    drawWoodenDoor(ctx, cx - 11, baseY - 42, 22, 42, true);

    // Cute glowing mushroom patch & flower pots outside
    for (const [mx, my, mr, col] of [
      [-60, -2, 6, "#d95763"],
      [-51, 3, 4.5, "#e67e5c"],
      [54, 1, 5.5, "#5cd4a4"],
    ] as const) {
      ctx.fillStyle = "#e8dcc8";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.fillRect(cx + mx - 2, baseY + my - 2, 4, 6);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx + mx, baseY + my - 2, mr, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  });

const createSmithyTexture = (): Texture =>
  bakeCanvasTexture(210, 178, 2, (ctx) => {
    const cx = 105;
    const baseY = 152;

    // Shadow
    ctx.fillStyle = "rgba(10, 8, 18, 0.46)";
    ctx.beginPath();
    ctx.ellipse(cx + 3, baseY + 4, 80, 19, 0, 0, Math.PI * 2);
    ctx.fill();

    // Broad stone furnace chimney
    ctx.fillStyle = "#524c54";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(cx + 26, baseY - 134, 28, 60, 3);
    ctx.fill();
    ctx.stroke();

    // Dark timber workshop walls
    const wallGrad = ctx.createLinearGradient(cx - 64, baseY - 68, cx + 64, baseY);
    wallGrad.addColorStop(0, "#7c614c");
    wallGrad.addColorStop(1, "#4e3c31");
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 64, baseY - 68, 128, 68, 3);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Open stone forge arch glowing hot orange!
    ctx.save();
    const forgeGlow = ctx.createRadialGradient(cx + 24, baseY - 16, 4, cx + 24, baseY - 16, 46);
    forgeGlow.addColorStop(0, "rgba(255, 165, 50, 0.65)");
    forgeGlow.addColorStop(1, "rgba(255, 90, 20, 0)");
    ctx.fillStyle = forgeGlow;
    ctx.fillRect(cx - 24, baseY - 58, 96, 76);

    ctx.fillStyle = "#2b2429";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx + 4, baseY);
    ctx.lineTo(cx + 4, baseY - 26);
    ctx.arc(cx + 24, baseY - 26, 20, Math.PI, 0);
    ctx.lineTo(cx + 44, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing furnace fire inside arch
    const fg = ctx.createRadialGradient(cx + 24, baseY - 12, 2, cx + 24, baseY - 12, 18);
    fg.addColorStop(0, "#fff4b8");
    fg.addColorStop(0.5, "#ff992b");
    fg.addColorStop(1, "#b8321a");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(cx + 24, baseY - 8, 14, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Left door & window
    drawWoodenDoor(ctx, cx - 44, baseY - 42, 22, 42, false);
    drawGlowingWindow(ctx, cx - 16, baseY - 46, 16, 18);

    // Rust-plum shingled roof
    drawShingledRoof(ctx, cx - 78, cx + 78, baseY - 118, baseY - 64, cx, "#472936", "#5e3645", "#a37b8b");

    // Iron anvil outside forge
    ctx.fillStyle = "#3a3e4d";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + 12, baseY + 6);
    ctx.lineTo(cx + 28, baseY + 6);
    ctx.lineTo(cx + 25, baseY - 2);
    ctx.lineTo(cx + 33, baseY - 7);
    ctx.lineTo(cx + 10, baseY - 7);
    ctx.lineTo(cx + 15, baseY - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Firewood log pile left
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = "#6e4b30";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx - 58 + (i % 3) * 6, baseY + 2 - Math.floor(i / 3) * 5, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  });

// ===== 4 TRUE GAMEPLAY LANDMARKS =====

const createWolfDenTexture = (): Texture =>
  bakeCanvasTexture(210, 140, 2, (ctx) => {
    const cx = 105;
    const baseY = 116;

    // Ground shadow
    ctx.fillStyle = "rgba(8, 6, 14, 0.5)";
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 4, 84, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Craggy mossy cave rock mound
    const rockGrad = ctx.createLinearGradient(cx - 70, baseY - 92, cx + 70, baseY);
    rockGrad.addColorStop(0, "#565a6e");
    rockGrad.addColorStop(0.55, "#3d4052");
    rockGrad.addColorStop(1, "#272938");
    ctx.fillStyle = rockGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(cx - 78, baseY);
    ctx.lineTo(cx - 66, baseY - 46);
    ctx.lineTo(cx - 34, baseY - 82);
    ctx.lineTo(cx + 4, baseY - 94);
    ctx.lineTo(cx + 46, baseY - 74);
    ctx.lineTo(cx + 72, baseY - 38);
    ctx.lineTo(cx + 80, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Moonlit rock top facets
    ctx.fillStyle = "rgba(138, 168, 206, 0.22)";
    ctx.beginPath();
    ctx.moveTo(cx - 66, baseY - 46);
    ctx.lineTo(cx - 34, baseY - 82);
    ctx.lineTo(cx + 4, baseY - 94);
    ctx.lineTo(cx - 10, baseY - 62);
    ctx.lineTo(cx - 42, baseY - 42);
    ctx.closePath();
    ctx.fill();

    // Moss drapes on rocks
    ctx.fillStyle = "#2d5242";
    ctx.beginPath();
    ctx.ellipse(cx - 38, baseY - 66, 16, 7, -0.4, 0, Math.PI * 2);
    ctx.ellipse(cx + 34, baseY - 58, 15, 6, 0.4, 0, Math.PI * 2);
    ctx.fill();

    // Dark gaping den mouth
    ctx.fillStyle = "#090710";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 36, baseY);
    ctx.quadraticCurveTo(cx - 34, baseY - 56, cx, baseY - 58);
    ctx.quadraticCurveTo(cx + 34, baseY - 56, cx + 36, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle glowing crimson wolf eyes peeking inside cave!
    ctx.fillStyle = "#ff4d5a";
    ctx.beginPath();
    ctx.ellipse(cx - 9, baseY - 28, 3.6, 2, 0.2, 0, Math.PI * 2);
    ctx.ellipse(cx + 9, baseY - 28, 3.6, 2, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Carved wooden wolf-head totem post to the left
    ctx.fillStyle = "#5c4230";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(cx - 68, baseY - 56, 14, 58, 3);
    ctx.fill();
    ctx.stroke();
    // Totem wolf ears
    ctx.beginPath();
    ctx.moveTo(cx - 68, baseY - 52);
    ctx.lineTo(cx - 72, baseY - 66);
    ctx.lineTo(cx - 61, baseY - 56);
    ctx.moveTo(cx - 54, baseY - 52);
    ctx.lineTo(cx - 50, baseY - 66);
    ctx.lineTo(cx - 61, baseY - 56);
    ctx.fill();
    ctx.stroke();
    // Glowing rune eyes on totem
    ctx.fillStyle = "#ff6854";
    ctx.beginPath();
    ctx.arc(cx - 64, baseY - 46, 1.8, 0, Math.PI * 2);
    ctx.arc(cx - 58, baseY - 46, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Small flickering ritual candle rock right
    ctx.fillStyle = "#f0dfc0";
    ctx.fillRect(cx + 50, baseY - 12, 5, 10);
    ctx.fillStyle = "#ffbd4a";
    ctx.beginPath();
    ctx.arc(cx + 52.5, baseY - 15, 3, 0, Math.PI * 2);
    ctx.fill();
  });

const createMasonLodgeTexture = (): Texture =>
  bakeCanvasTexture(172, 162, 2, (ctx) => {
    const cx = 86;
    const baseY = 138;

    // Shadow
    ctx.fillStyle = "rgba(8, 6, 16, 0.45)";
    ctx.beginPath();
    ctx.ellipse(cx + 2, baseY + 4, 62, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Carved stone guildhall body
    const g = ctx.createLinearGradient(cx - 50, baseY - 72, cx + 50, baseY);
    g.addColorStop(0, "#918c94");
    g.addColorStop(1, "#5c5766");
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(cx - 50, baseY - 72, 100, 72, 3);
    ctx.fill();
    ctx.stroke();

    // Two stone pillars flanking arched doorway
    for (const px of [-30, 22]) {
      ctx.fillStyle = "#b0aab4";
      ctx.beginPath();
      ctx.roundRect(cx + px, baseY - 64, 10, 64, 2);
      ctx.fill();
      ctx.stroke();
    }

    drawWoodenDoor(ctx, cx - 14, baseY - 44, 28, 44, true);

    // Emerald-gold shingled roof
    drawShingledRoof(ctx, cx - 64, cx + 64, baseY - 114, baseY - 68, cx, "#1d3d35", "#295449", "#69bd9d");

    // Golden Mason Compass & Square Emblem in pediment!
    ctx.strokeStyle = "#f2c962";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx, baseY - 100);
    ctx.lineTo(cx - 10, baseY - 82);
    ctx.moveTo(cx, baseY - 100);
    ctx.lineTo(cx + 10, baseY - 82);
    ctx.moveTo(cx - 9, baseY - 88);
    ctx.lineTo(cx, baseY - 79);
    ctx.lineTo(cx + 9, baseY - 88);
    ctx.stroke();

    // Warm sconces on pillars
    for (const sx of [-25, 27]) {
      ctx.fillStyle = "#ffe28a";
      ctx.beginPath();
      ctx.arc(cx + sx, baseY - 42, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  });

const createShadowWoodsTexture = (): Texture =>
  bakeCanvasTexture(176, 172, 2, (ctx) => {
    const cx = 88;
    const baseY = 148;

    // Shadow
    ctx.fillStyle = "rgba(8, 6, 16, 0.48)";
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 4, 62, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gnarled twisted dead-oak arch
    ctx.fillStyle = "#352938";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(cx - 48, baseY);
    ctx.quadraticCurveTo(cx - 56, baseY - 72, cx - 10, baseY - 102);
    ctx.quadraticCurveTo(cx + 38, baseY - 118, cx + 52, baseY - 64);
    ctx.lineTo(cx + 58, baseY);
    ctx.lineTo(cx + 34, baseY);
    ctx.quadraticCurveTo(cx + 30, baseY - 58, cx + 2, baseY - 72);
    ctx.quadraticCurveTo(cx - 26, baseY - 64, cx - 26, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dead twisted branches
    ctx.strokeStyle = "#3c2e42";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx - 34, baseY - 84);
    ctx.quadraticCurveTo(cx - 62, baseY - 104, cx - 68, baseY - 126);
    ctx.moveTo(cx + 22, baseY - 96);
    ctx.quadraticCurveTo(cx + 54, baseY - 116, cx + 62, baseY - 134);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Dark swirling bramble canopy behind arch
    ctx.fillStyle = "#222b42";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    for (const [bx, by, br] of [
      [-34, -108, 22],
      [0, -122, 26],
      [34, -106, 22],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + bx, baseY + by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Moonlit rim highlights on bramble & arch
    ctx.fillStyle = "rgba(148, 178, 232, 0.24)";
    ctx.beginPath();
    ctx.arc(cx - 8, baseY - 126, 12, 0, Math.PI * 2);
    ctx.arc(cx - 38, baseY - 112, 9, 0, Math.PI * 2);
    ctx.fill();

    // Mysterious watching violet-gold eyes peering inside the dark arch
    ctx.fillStyle = "#d694ff";
    ctx.beginPath();
    ctx.ellipse(cx + 12, baseY - 26, 3.2, 1.9, 0.15, 0, Math.PI * 2);
    ctx.ellipse(cx + 22, baseY - 26, 3.2, 1.9, -0.15, 0, Math.PI * 2);
    ctx.fill();

    // Hanging crooked lantern from branch with radiant aura
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 10, baseY - 74);
    ctx.lineTo(cx - 10, baseY - 56);
    ctx.stroke();
    const lg = ctx.createRadialGradient(cx - 10, baseY - 50, 2, cx - 10, baseY - 50, 26);
    lg.addColorStop(0, "rgba(218, 150, 255, 0.55)");
    lg.addColorStop(1, "rgba(180, 90, 255, 0)");
    ctx.fillStyle = lg;
    ctx.fillRect(cx - 36, baseY - 76, 52, 52);
    ctx.fillStyle = "#e6b3ff";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(cx - 14.5, baseY - 56, 9, 12, 3);
    ctx.fill();
    ctx.stroke();
  });

const createOmenShrineTexture = (): Texture =>
  bakeCanvasTexture(150, 118, 2, (ctx) => {
    const cx = 75;
    const baseY = 96;

    // Shadow
    ctx.fillStyle = "rgba(8, 6, 16, 0.44)";
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 2, 54, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3 Standing mossy rune monoliths
    const drawStone = (sx: number, sy: number, sw: number, sh: number, tilt: number) => {
      ctx.save();
      ctx.translate(cx + sx, baseY + sy);
      ctx.rotate(tilt);
      const sg = ctx.createLinearGradient(-sw / 2, -sh, sw / 2, 0);
      sg.addColorStop(0, "#75738a");
      sg.addColorStop(1, "#444357");
      ctx.fillStyle = sg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-sw * 0.5, 0);
      ctx.lineTo(-sw * 0.42, -sh * 0.82);
      ctx.lineTo(0, -sh);
      ctx.lineTo(sw * 0.42, -sh * 0.78);
      ctx.lineTo(sw * 0.48, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing carved rune
      ctx.strokeStyle = "#d9a2ff";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -sh * 0.72);
      ctx.lineTo(0, -sh * 0.25);
      ctx.moveTo(-sw * 0.2, -sh * 0.54);
      ctx.lineTo(sw * 0.2, -sh * 0.42);
      ctx.stroke();
      ctx.restore();
    };

    drawStone(-34, -4, 20, 48, -0.14);
    drawStone(34, -4, 20, 46, 0.14);
    drawStone(0, -14, 24, 58, 0);

    // Central carved stone brazier bowl
    ctx.fillStyle = "#524d5c";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 14, baseY);
    ctx.lineTo(cx - 18, baseY - 16);
    ctx.lineTo(cx + 18, baseY - 16);
    ctx.lineTo(cx + 14, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing mystic coals
    ctx.fillStyle = "#d98cff";
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 16, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  });

// ===== STYLIZED TREES (3 ARCHETYPES, HAND-INKED) =====

const createPineTreeTexture = (variant: number): Texture =>
  bakeCanvasTexture(110, 145, 2, (ctx) => {
    const cx = 55;
    const baseY = 128;
    const dark = variant === 0 ? "#18332c" : variant === 1 ? "#1c3836" : "#152b2a";
    const mid = variant === 0 ? "#244c3f" : variant === 1 ? "#28504b" : "#1f3e3b";
    const rim = variant === 0 ? "#5a8f7a" : variant === 1 ? "#669c9c" : "#4e7c7e";

    // Ground shadow
    ctx.fillStyle = "rgba(8, 10, 18, 0.44)";
    ctx.beginPath();
    ctx.ellipse(cx + 3, baseY + 2, 28, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tapered woody trunk
    ctx.fillStyle = "#473124";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 7, baseY);
    ctx.lineTo(cx - 4, baseY - 24);
    ctx.lineTo(cx + 4, baseY - 24);
    ctx.lineTo(cx + 7, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4 scalloped bough tiers (NOT flat triangles!)
    const tiers = [
      { y: baseY - 18, w: 38, h: 36 },
      { y: baseY - 40, w: 32, h: 34 },
      { y: baseY - 62, w: 25, h: 32 },
      { y: baseY - 82, w: 18, h: 30 },
    ];

    tiers.forEach((tier, idx) => {
      ctx.beginPath();
      ctx.moveTo(cx, tier.y - tier.h);
      ctx.quadraticCurveTo(cx + tier.w * 0.52, tier.y - tier.h * 0.4, cx + tier.w, tier.y);
      // Scalloped bottom edge
      ctx.quadraticCurveTo(cx + tier.w * 0.55, tier.y + 7, cx + tier.w * 0.3, tier.y + 2);
      ctx.quadraticCurveTo(cx, tier.y + 9, cx - tier.w * 0.3, tier.y + 2);
      ctx.quadraticCurveTo(cx - tier.w * 0.55, tier.y + 7, cx - tier.w, tier.y);
      ctx.quadraticCurveTo(cx - tier.w * 0.52, tier.y - tier.h * 0.4, cx, tier.y - tier.h);
      ctx.closePath();

      const grad = ctx.createLinearGradient(cx - tier.w, tier.y - tier.h, cx + tier.w, tier.y);
      grad.addColorStop(0, idx >= 2 ? rim : mid);
      grad.addColorStop(0.45, mid);
      grad.addColorStop(1, dark);
      ctx.fillStyle = grad;
      ctx.fill();

      // Moonlit left edge highlight
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = rim;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - tier.w + 2, tier.y);
      ctx.quadraticCurveTo(cx - tier.w * 0.5, tier.y - tier.h * 0.42, cx, tier.y - tier.h + 2);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    });
  });

const createRoundOakTexture = (): Texture =>
  bakeCanvasTexture(124, 136, 2, (ctx) => {
    const cx = 62;
    const baseY = 120;

    ctx.fillStyle = "rgba(8, 10, 18, 0.44)";
    ctx.beginPath();
    ctx.ellipse(cx + 3, baseY + 2, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk + roots
    ctx.fillStyle = "#523828";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 12, baseY);
    ctx.quadraticCurveTo(cx - 6, baseY - 18, cx - 7, baseY - 38);
    ctx.lineTo(cx + 7, baseY - 38);
    ctx.quadraticCurveTo(cx + 6, baseY - 18, cx + 13, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Fluffy clustered foliage puffs
    const puffs = [
      { x: -24, y: -56, r: 22, c: "#1d3d33" },
      { x: 24, y: -54, r: 22, c: "#18332c" },
      { x: 0, y: -78, r: 27, c: "#2b5946" },
      { x: -16, y: -68, r: 22, c: "#356b54" },
      { x: 16, y: -66, r: 21, c: "#224a3c" },
      { x: 0, y: -54, r: 23, c: "#275242" },
    ];
    puffs.forEach((p) => {
      ctx.fillStyle = p.c;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx + p.x, baseY + p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Moonlit highlight crescent on top-left puffs
    ctx.fillStyle = "rgba(128, 186, 152, 0.34)";
    ctx.beginPath();
    ctx.arc(cx - 10, baseY - 82, 13, 0, Math.PI * 2);
    ctx.arc(cx - 24, baseY - 64, 9, 0, Math.PI * 2);
    ctx.fill();
  });

// ===== STORYTELLING PROPS: LAMP POST, BENCH, FENCE, BOULDER =====

const createLampPostTexture = (): Texture =>
  bakeCanvasTexture(56, 98, 2, (ctx) => {
    const cx = 28;
    const baseY = 86;

    // Shadow
    ctx.fillStyle = "rgba(8, 8, 16, 0.42)";
    ctx.beginPath();
    ctx.ellipse(cx + 2, baseY + 2, 12, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone pedestal
    ctx.fillStyle = "#5c5763";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 7, baseY - 9, 14, 10, 2);
    ctx.fill();
    ctx.stroke();

    // Wrought-iron post + curved hook
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, baseY - 8);
    ctx.lineTo(cx, baseY - 66);
    ctx.quadraticCurveTo(cx, baseY - 76, cx + 11, baseY - 74);
    ctx.stroke();
    ctx.strokeStyle = "#3a3d4f";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Lantern cage & warm glass core
    const lx = cx + 11;
    const ly = baseY - 62;
    ctx.fillStyle = "#ffe494";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(lx - 5, ly - 5, 10, 13, 3);
    ctx.fill();
    ctx.stroke();

    // Lantern cap
    ctx.fillStyle = "#2b2c3b";
    ctx.beginPath();
    ctx.moveTo(lx - 7, ly - 4);
    ctx.lineTo(lx, ly - 11);
    ctx.lineTo(lx + 7, ly - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

const createLogBenchTexture = (): Texture =>
  bakeCanvasTexture(68, 34, 2, (ctx) => {
    const cx = 34;
    const cy = 20;

    ctx.fillStyle = "rgba(8, 8, 16, 0.42)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 6, 28, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stub legs
    ctx.fillStyle = "#3c271c";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(cx - 21, cy, 7, 8);
    ctx.strokeRect(cx - 21, cy, 7, 8);
    ctx.fillRect(cx + 14, cy, 7, 8);
    ctx.strokeRect(cx + 14, cy, 7, 8);

    // Hewn timber log seat
    const lg = ctx.createLinearGradient(cx, cy - 8, cx, cy + 5);
    lg.addColorStop(0, "#8f6241");
    lg.addColorStop(0.6, "#69452c");
    lg.addColorStop(1, "#472d1d");
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.roundRect(cx - 26, cy - 7, 52, 12, 5);
    ctx.fill();
    ctx.stroke();

    // Wood grain highlight
    ctx.strokeStyle = "rgba(232, 194, 146, 0.28)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy - 4);
    ctx.lineTo(cx + 18, cy - 4);
    ctx.stroke();
  });

const createFenceTexture = (): Texture =>
  bakeCanvasTexture(80, 38, 2, (ctx) => {
    ctx.fillStyle = "rgba(8, 8, 16, 0.35)";
    ctx.beginPath();
    ctx.ellipse(40, 32, 34, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rails
    ctx.fillStyle = "#6e4d36";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    for (const ry of [12, 21]) {
      ctx.beginPath();
      ctx.roundRect(6, ry, 68, 5, 2);
      ctx.fill();
      ctx.stroke();
    }
    // Posts
    for (const px of [10, 38, 66]) {
      ctx.fillStyle = "#5b3e2b";
      ctx.beginPath();
      ctx.roundRect(px - 3.5, 6, 7, 25, 2);
      ctx.fill();
      ctx.stroke();
    }
  });

const createMossyBoulderTexture = (): Texture =>
  bakeCanvasTexture(56, 40, 2, (ctx) => {
    ctx.fillStyle = "rgba(8, 8, 16, 0.4)";
    ctx.beginPath();
    ctx.ellipse(28, 32, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    const g = ctx.createLinearGradient(10, 8, 44, 32);
    g.addColorStop(0, "#79788a");
    g.addColorStop(0.6, "#555466");
    g.addColorStop(1, "#383847");
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(8, 30);
    ctx.quadraticCurveTo(10, 12, 26, 9);
    ctx.quadraticCurveTo(44, 10, 48, 28);
    ctx.quadraticCurveTo(28, 35, 8, 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Moss cap
    ctx.fillStyle = "#36634d";
    ctx.beginPath();
    ctx.ellipse(24, 14, 11, 4.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
  });

// ===== HERO CENTERPIECES: CAMPFIRE & RITUAL CARD TABLE =====

const createCardTableProp = (): WorldProp => {
  const tex = bakeCanvasTexture(114, 82, 2, (ctx) => {
    const cx = 57;
    const cy = 50;

    // Ground shadow
    ctx.fillStyle = "rgba(8, 6, 14, 0.52)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 16, 46, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Carved table legs
    ctx.fillStyle = "#3a2417";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    for (const lx of [-32, 24]) {
      ctx.beginPath();
      ctx.roundRect(cx + lx, cy - 2, 8, 18, 2);
      ctx.fill();
      ctx.stroke();
    }

    // Oak tabletop
    const tg = ctx.createLinearGradient(cx, cy - 22, cx, cy + 6);
    tg.addColorStop(0, "#7d5235");
    tg.addColorStop(1, "#4e311f");
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.roundRect(cx - 42, cy - 22, 84, 28, 8);
    ctx.fill();
    ctx.stroke();

    // Crimson & gold velvet runner
    ctx.fillStyle = "#6e2230";
    ctx.strokeStyle = "#e8bc54";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(cx - 32, cy - 20, 64, 24, 4);
    ctx.fill();
    ctx.stroke();

    // 3 Fanned Tarot / Role Cards
    const cards = [
      { x: -20, y: -9, rot: -0.14 },
      { x: 0, y: -11, rot: 0 },
      { x: 20, y: -9, rot: 0.14 },
    ];
    cards.forEach((c) => {
      ctx.save();
      ctx.translate(cx + c.x, cy + c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = "rgba(10, 6, 14, 0.45)";
      ctx.fillRect(-7, -7, 15, 19);
      ctx.fillStyle = "#221426";
      ctx.strokeStyle = "#f2ca63";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-7.5, -9.5, 15, 19, 2.5);
      ctx.fill();
      ctx.stroke();
      // Diamond arcane glyph
      ctx.fillStyle = "#f2ca63";
      ctx.beginPath();
      ctx.moveTo(0, -4.5);
      ctx.lineTo(3.5, 0);
      ctx.lineTo(0, 4.5);
      ctx.lineTo(-3.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // Wax candle on right corner
    ctx.fillStyle = "#f4e6c8";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx + 31, cy - 26, 6, 13, 1.5);
    ctx.fill();
    ctx.stroke();
  });

  const node = new Container();
  const sprite = new Sprite(tex);
  sprite.anchor.set(0.5, 0.82);
  sprite.width = 114;
  sprite.height = 82;
  node.addChild(sprite);

  // Live flickering candle flame + card shimmer
  const candleFlame = new Graphics()
    .circle(0, 0, 8)
    .fill({ color: 0xffb347, alpha: 0.3 })
    .ellipse(0, -1, 2.4, 4.2)
    .fill({ color: 0xffe99c });
  candleFlame.blendMode = "add";
  candleFlame.position.set(34, -44);
  node.addChild(candleFlame);

  const posX = CX;
  const posY = CY - 64;
  node.position.set(posX, posY);

  return {
    node,
    sortY: posY,
    update: (elapsed) => {
      const f = 0.85 + 0.15 * Math.sin(elapsed * 13.5);
      candleFlame.scale.set(f, 0.9 + 0.18 * Math.sin(elapsed * 18.2));
    },
  };
};

const createCampfireProp = (): WorldProp => {
  const pitTex = bakeCanvasTexture(124, 78, 2, (ctx) => {
    const cx = 62;
    const cy = 46;

    // Warm dark ash bed + shadow
    ctx.fillStyle = "rgba(8, 6, 14, 0.52)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, 48, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner glowing red-orange coal bed
    const coalGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 30);
    coalGrad.addColorStop(0, "#ff9933");
    coalGrad.addColorStop(0.55, "#b33819");
    coalGrad.addColorStop(1, "#261714");
    ctx.fillStyle = coalGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 31, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ring of 11 hand-inked beveled hearth stones
    for (let i = 0; i < 11; i += 1) {
      const a = (i / 11) * Math.PI * 2;
      const sx = cx + Math.cos(a) * 35;
      const sy = cy + Math.sin(a) * 15;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = i % 2 === 0 ? "#68626b" : "#534e59";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Warm inner highlight facing fire
      ctx.fillStyle = "rgba(255, 178, 86, 0.34)";
      ctx.beginPath();
      ctx.ellipse(-Math.cos(a) * 3, -Math.sin(a) * 2 - 1, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Crossed charred firewood logs
    for (const [rot, col] of [
      [0.36, "#3a2519"],
      [-0.36, "#4d3121"],
      [0.08, "#2e1d14"],
    ] as const) {
      ctx.save();
      ctx.translate(cx, cy - 2);
      ctx.rotate(rot);
      ctx.fillStyle = col;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-24, -4.5, 48, 9, 4);
      ctx.fill();
      ctx.stroke();
      // Glowing ember tip
      ctx.fillStyle = "#ff6e26";
      ctx.beginPath();
      ctx.arc(-18, 0, 2.2, 0, Math.PI * 2);
      ctx.arc(17, 0, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  });

  const node = new Container();
  const pitSprite = new Sprite(pitTex);
  pitSprite.anchor.set(0.5, 0.62);
  pitSprite.width = 124;
  pitSprite.height = 78;
  node.addChild(pitSprite);

  // Soft warm radial ground glow sprite
  const glowTex = bakeCanvasTexture(220, 150, 1, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255, 198, 96, 0.42)");
    g.addColorStop(0.4, "rgba(255, 132, 42, 0.22)");
    g.addColorStop(0.75, "rgba(220, 78, 28, 0.08)");
    g.addColorStop(1, "rgba(220, 78, 28, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const warmGlow = new Sprite(glowTex);
  warmGlow.anchor.set(0.5);
  warmGlow.blendMode = "add";
  warmGlow.position.set(0, -4);
  node.addChild(warmGlow);

  // Multi-layered stylized organic flame tongues
  const drawFlameShape = (w: number, h: number, color: number, outline = false): Graphics => {
    const g = new Graphics();
    g.moveTo(-w, 0)
      .bezierCurveTo(-w * 1.25, -h * 0.4, -w * 0.35, -h * 0.72, 0, -h)
      .bezierCurveTo(w * 0.35, -h * 0.72, w * 1.25, -h * 0.4, w, 0)
      .quadraticCurveTo(0, w * 0.45, -w, 0)
      .fill({ color });
    if (outline) {
      g.stroke({ width: 2, color: 0x3b1214, alpha: 0.7 });
    }
    return g;
  };

  const flames = [
    drawFlameShape(24, 58, 0xd93c28, true),
    drawFlameShape(18, 48, 0xff7b24),
    drawFlameShape(13, 36, 0xffb83d),
    drawFlameShape(7, 22, 0xfff1ad),
  ];
  flames.forEach((f) => {
    f.y = -2;
    node.addChild(f);
  });

  // Rising bright embers
  const rand = createRandom(4242);
  const embers = Array.from({ length: 18 }, () => {
    const g = new Graphics().circle(0, 0, 1.5 + rand() * 1.4).fill({ color: rand() > 0.35 ? 0xffd26a : 0xff7e33 });
    g.blendMode = "add";
    node.addChild(g);
    return {
      g,
      phase: rand(),
      speed: 0.22 + rand() * 0.24,
      drift: (rand() - 0.5) * 56,
      amp: 5 + rand() * 8,
    };
  });

  const posX = CX;
  const posY = CY + 8;
  node.position.set(posX, posY);

  return {
    node,
    sortY: posY,
    update: (elapsed, _delta, dayT, nightT) => {
      const flicker =
        0.5 +
        0.24 * Math.sin(elapsed * 8.7) +
        0.16 * Math.sin(elapsed * 14.3 + 1.1) +
        0.1 * Math.sin(elapsed * 22.9);

      const scaleMod = lerp(1, 0.78, nightT);
      warmGlow.alpha = (0.76 + flicker * 0.36) * lerp(1, 0.65, dayT) * lerp(1, 0.55, nightT);
      warmGlow.scale.set(1 + 0.04 * Math.sin(elapsed * 5.2));

      flames.forEach((f, i) => {
        const w = Math.sin(elapsed * (6.8 + i * 2.1) + i * 1.5);
        const h = Math.sin(elapsed * (9.2 + i * 2.8) + i * 0.9);
        f.scale.set((1 + 0.08 * w) * scaleMod, (1 + 0.14 * h) * scaleMod);
        f.skew.x = 0.09 * Math.sin(elapsed * (4.8 + i * 1.1) + i * 1.9);
      });

      embers.forEach((e) => {
        const t = (elapsed * e.speed + e.phase) % 1;
        e.g.position.set(Math.sin(t * 7 + e.phase * 12) * e.amp + e.drift * t, -14 - t * 135);
        e.g.alpha = Math.sin(t * Math.PI) * lerp(0.95, 0.45, nightT);
        e.g.scale.set(1 - t * 0.65);
      });
    },
  };
};

// ===== MAIN WORLD BUILDER =====

export const buildWorldProps = (): WorldPropsResult => {
  const props: WorldProp[] = [];
  const lights: WorldLightSource[] = [];
  const chimneys: Array<{ x: number; y: number }> = [];

  const addStaticSprite = (
    tex: Texture,
    x: number,
    y: number,
    w: number,
    h: number,
    anchorY = 0.86,
    scale = 1,
    swayAmount = 0,
    swayPhase = 0,
  ): Container => {
    const node = new Container();
    const sprite = new Sprite(tex);
    sprite.anchor.set(0.5, anchorY);
    sprite.width = w;
    sprite.height = h;
    node.addChild(sprite);
    node.position.set(x, y);
    node.scale.set(scale);

    props.push({
      node,
      sortY: y,
      update:
        swayAmount > 0
          ? (elapsed) => {
              sprite.skew.x = Math.sin(elapsed * 1.45 + swayPhase) * swayAmount;
            }
          : undefined,
    });
    return node;
  };

  // --- 1. Hero Centerpieces ---
  props.push(createCardTableProp());
  props.push(createCampfireProp());
  lights.push(
    { x: CX, y: CY + 4, radius: 345, color: "#ffb854", intensity: 1.0, flicker: 0.14, phase: 0, kind: "fire" },
    { x: CX + 34, y: CY - 105, radius: 85, color: "#ffd884", intensity: 0.55, flicker: 0.12, phase: 1.8, kind: "lamp" },
  );

  // --- 2. Four Distinct Village Buildings ---
  const tavernTex = createTavernTexture();
  addStaticSprite(tavernTex, 265, 224, 220, 195, 0.86, 0.96);
  lights.push({ x: 265, y: 185, radius: 170, color: "#ffb754", intensity: 0.72, flicker: 0.08, phase: 0.7, kind: "window" });
  chimneys.push({ x: 308, y: 74 });

  const chapelTex = createChapelTexture();
  addStaticSprite(chapelTex, 940, 222, 196, 215, 0.87, 0.95);
  lights.push({ x: 940, y: 175, radius: 160, color: "#ffc266", intensity: 0.65, flicker: 0.06, phase: 1.4, kind: "window" });

  const apothecaryTex = createApothecaryTexture();
  addStaticSprite(apothecaryTex, 245, 650, 196, 178, 0.86, 0.95);
  lights.push(
    { x: 215, y: 612, radius: 120, color: "#5ef2b6", intensity: 0.62, flicker: 0.08, phase: 2.3, kind: "window" },
    { x: 278, y: 612, radius: 120, color: "#ffba58", intensity: 0.58, flicker: 0.07, phase: 3.1, kind: "window" },
  );
  chimneys.push({ x: 210, y: 525 });

  const smithyTex = createSmithyTexture();
  addStaticSprite(smithyTex, 955, 648, 210, 178, 0.86, 0.95);
  lights.push({ x: 978, y: 625, radius: 175, color: "#ff8c33", intensity: 0.78, flicker: 0.16, phase: 4.0, kind: "forge" });
  chimneys.push({ x: 988, y: 518 });

  // --- 3. Four Gameplay Landmarks ---
  const wolfDenTex = createWolfDenTexture();
  addStaticSprite(wolfDenTex, 600, 134, 210, 140, 0.84, 0.96);
  lights.push({ x: 600, y: 112, radius: 125, color: "#ff5c5c", intensity: 0.42, flicker: 0.14, phase: 2.1, kind: "shrine" });

  const masonTex = createMasonLodgeTexture();
  addStaticSprite(masonTex, 132, 428, 172, 162, 0.86, 0.94);
  lights.push({ x: 132, y: 392, radius: 140, color: "#ffd270", intensity: 0.62, flicker: 0.07, phase: 3.4, kind: "window" });

  const shadowWoodsTex = createShadowWoodsTexture();
  addStaticSprite(shadowWoodsTex, 1068, 428, 176, 172, 0.86, 0.96);
  lights.push({ x: 1058, y: 382, radius: 155, color: "#c985ff", intensity: 0.72, flicker: 0.1, phase: 5.0, kind: "shrine" });

  const omenShrineTex = createOmenShrineTexture();
  addStaticSprite(omenShrineTex, 600, 720, 150, 118, 0.84, 0.95);
  // Animated violet-gold mystic flame in brazier
  const omenFlame = new Graphics()
    .circle(0, 0, 14)
    .fill({ color: 0xc978ff, alpha: 0.25 })
    .poly([-7, 0, 0, -20, 7, 0])
    .fill({ color: 0xd48cff })
    .poly([-3.5, 0, 0, -12, 3.5, 0])
    .fill({ color: 0xffe9a6 });
  omenFlame.blendMode = "add";
  omenFlame.position.set(600, 702);
  props.push({
    node: omenFlame,
    sortY: 721,
    update: (elapsed) => {
      omenFlame.scale.set(0.95 + 0.08 * Math.sin(elapsed * 8.1), 0.92 + 0.14 * Math.sin(elapsed * 11.4));
    },
  });
  lights.push({ x: 600, y: 696, radius: 140, color: "#cf8cff", intensity: 0.56, flicker: 0.12, phase: 1.1, kind: "shrine" });

  // --- 4. Cozy Village Lamp Posts around the plaza ---
  const lampTex = createLampPostTexture();
  const lampCoords: Array<[number, number]> = [
    [418, 246],
    [782, 246],
    [325, 422],
    [875, 422],
    [438, 602],
    [762, 602],
  ];
  lampCoords.forEach(([lx, ly], idx) => {
    addStaticSprite(lampTex, lx, ly, 56, 98, 0.88, 0.92);
    lights.push({
      x: lx + 10,
      y: ly - 56,
      radius: 132,
      color: "#ffc96b",
      intensity: 0.68,
      flicker: 0.09,
      phase: idx * 1.37,
      kind: "lamp",
    });
  });

  // --- 5. Log Benches around the campfire plaza ---
  const benchTex = createLogBenchTexture();
  addStaticSprite(benchTex, CX - 118, CY + 48, 68, 34, 0.65, 0.95);
  addStaticSprite(benchTex, CX + 118, CY + 48, 68, 34, 0.65, 0.95);
  addStaticSprite(benchTex, CX, CY + 112, 68, 34, 0.65, 0.95);

  // --- 6. Split-Rail Fences & Mossy Boulders framing the paths ---
  const fenceTex = createFenceTexture();
  for (const [fx, fy, sc] of [
    [352, 246, 0.82],
    [848, 246, 0.82],
    [362, 628, 0.85],
    [838, 628, 0.85],
  ] as const) {
    addStaticSprite(fenceTex, fx, fy, 80, 38, 0.84, sc);
  }

  const boulderTex = createMossyBoulderTexture();
  for (const [bx, by, sc] of [
    [495, 160, 0.9],
    [712, 165, 0.8],
    [225, 318, 0.85],
    [975, 322, 0.92],
    [215, 535, 0.82],
    [985, 535, 0.88],
    [510, 695, 0.78],
    [695, 698, 0.85],
  ] as const) {
    addStaticSprite(boulderTex, bx, by, 56, 40, 0.8, sc);
  }

  // --- 7. Organic Stylized Forest framing the village ---
  const pineTextures = [createPineTreeTexture(0), createPineTreeTexture(1), createPineTreeTexture(2)];
  const oakTex = createRoundOakTexture();
  const rand = createRandom(8842);

  // Curated forest clusters (avoiding buildings & paths so nothing awkwardly overlaps!)
  const treeSpots: Array<[number, number, number, "pine" | "oak"]> = [
    // Top-left woods
    [85, 110, 1.15, "pine"],
    [142, 86, 1.05, "oak"],
    [195, 98, 0.92, "pine"],
    [70, 195, 1.08, "pine"],
    [125, 245, 0.95, "oak"],
    [65, 305, 1.12, "pine"],
    // North forest flanking Wolf Den
    [395, 118, 1.04, "pine"],
    [452, 92, 1.18, "pine"],
    [492, 115, 0.92, "oak"],
    [708, 114, 0.95, "oak"],
    [752, 94, 1.15, "pine"],
    [810, 122, 1.0, "pine"],
    // Top-right woods
    [1045, 102, 1.08, "pine"],
    [1110, 96, 1.15, "oak"],
    [1148, 185, 1.12, "pine"],
    [1092, 260, 0.94, "pine"],
    [1146, 315, 1.08, "oak"],
    // West flank below Mason Lodge
    [62, 515, 1.12, "pine"],
    [118, 562, 0.96, "oak"],
    [78, 635, 1.15, "pine"],
    [136, 718, 1.08, "pine"],
    [82, 765, 1.18, "pine"],
    // East flank below Shadow Woods
    [1142, 512, 1.1, "pine"],
    [1086, 560, 0.96, "pine"],
    [1138, 642, 1.15, "oak"],
    [1078, 725, 1.05, "pine"],
    [1144, 772, 1.18, "pine"],
    // South forest framing Omen Shrine
    [255, 765, 1.05, "pine"],
    [332, 742, 0.96, "oak"],
    [418, 756, 1.12, "pine"],
    [478, 774, 0.95, "pine"],
    [726, 772, 0.98, "pine"],
    [790, 752, 1.12, "oak"],
    [876, 745, 0.98, "pine"],
    [955, 768, 1.08, "pine"],
  ];

  treeSpots.forEach(([tx, ty, sc, kind], idx) => {
    const jx = tx + (rand() - 0.5) * 14;
    const jy = ty + (rand() - 0.5) * 10;
    if (kind === "oak") {
      addStaticSprite(oakTex, jx, jy, 124, 136, 0.88, sc, 0.014, idx * 0.9);
    } else {
      const pTex = pineTextures[idx % pineTextures.length];
      addStaticSprite(pTex, jx, jy, 110, 145, 0.88, sc, 0.018, idx * 0.7);
    }
  });

  return { props, lights, chimneys };
};
