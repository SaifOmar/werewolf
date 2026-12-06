import { Container, Graphics, Sprite, type Texture } from "pixi.js";
import { VILLAGE_WORLD } from "@werewolf/shared";
import { bakeCanvasTexture, createRandom, INK, lerp } from "./prng";

export interface WorldLightSource {
  x: number;
  y: number;
  radius: number;
  color: string;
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

// ===== WEATHERED GOTHIC BUILDING HELPERS =====

const drawWeatheredRoof = (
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
  ctx.beginPath();
  ctx.moveTo(leftX, eaveY);
  ctx.lineTo(peakX, topY);
  ctx.lineTo(rightX, eaveY);
  ctx.lineTo(rightX - 4, eaveY + 6);
  ctx.lineTo(leftX + 4, eaveY + 6);
  ctx.closePath();
  ctx.fillStyle = baseColor;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(leftX, eaveY + 6);
  ctx.lineTo(peakX, topY);
  ctx.lineTo(peakX, eaveY + 6);
  ctx.closePath();
  ctx.fillStyle = lightSideColor;
  ctx.fill();

  // Weathered irregular slate shingle courses
  const rows = 6;
  ctx.strokeStyle = "rgba(8, 7, 12, 0.55)";
  ctx.lineWidth = 1.3;
  for (let r = 1; r < rows; r += 1) {
    const t = r / rows;
    const ry = lerp(topY + 5, eaveY - 2, t);
    const xL = lerp(peakX, leftX, t);
    const xR = lerp(peakX, rightX, t);
    ctx.beginPath();
    ctx.moveTo(xL, ry);
    ctx.lineTo(xR, ry);
    for (let sx = xL + ((r % 2) * 5); sx < xR; sx += 11) {
      ctx.moveTo(sx, ry);
      ctx.lineTo(sx, ry + 7);
    }
    ctx.stroke();
  }

  // Subtle damp moss stain on roof slope
  ctx.fillStyle = "rgba(38, 56, 44, 0.25)";
  ctx.beginPath();
  ctx.ellipse(lerp(leftX, peakX, 0.45), lerp(eaveY, topY, 0.35), 18, 8, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // Cold faint moonlit ridge line
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftX + 4, eaveY - 1);
  ctx.lineTo(peakX, topY + 2);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(leftX, eaveY);
  ctx.lineTo(peakX, topY);
  ctx.lineTo(rightX, eaveY);
  ctx.lineTo(rightX - 4, eaveY + 6);
  ctx.lineTo(leftX + 4, eaveY + 6);
  ctx.closePath();
  ctx.stroke();
};

const drawWindow = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  lit: boolean,
  glowCore = "#d9923b",
  glowEdge = "#7a3e19",
  arched = false,
): void => {
  ctx.save();
  if (lit) {
    const spill = ctx.createRadialGradient(x + w / 2, y + h / 2, 1, x + w / 2, y + h / 2, Math.max(w, h) * 1.1);
    spill.addColorStop(0, "rgba(218, 134, 48, 0.26)");
    spill.addColorStop(1, "rgba(180, 90, 24, 0)");
    ctx.fillStyle = spill;
    ctx.fillRect(x - w, y - h, w * 3, h * 3);
  }

  const path = () => {
    ctx.beginPath();
    if (arched) {
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + w / 2);
      ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
    } else {
      ctx.roundRect(x, y, w, h, 2);
    }
  };

  path();
  if (lit) {
    const wg = ctx.createLinearGradient(x, y, x, y + h);
    wg.addColorStop(0, glowCore);
    wg.addColorStop(1, glowEdge);
    ctx.fillStyle = wg;
  } else {
    ctx.fillStyle = "#14131a";
  }
  ctx.fill();

  // Dark iron mullions
  ctx.strokeStyle = "#191314";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 1);
  ctx.lineTo(x + w / 2, y + h - 1);
  ctx.moveTo(x + 1, y + h * 0.54);
  ctx.lineTo(x + w - 1, y + h * 0.54);
  ctx.stroke();

  path();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.1;
  ctx.stroke();

  ctx.fillStyle = "#2f241f";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x - 2, y + h - 1, w + 4, 3.6, 1.2);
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
    ctx.roundRect(x, y, w, h, 2.5);
  }
  const dg = ctx.createLinearGradient(x, y, x + w, y);
  dg.addColorStop(0, "#35241b");
  dg.addColorStop(0.55, "#271a14");
  dg.addColorStop(1, "#1a110d");
  ctx.fillStyle = dg;
  ctx.fill();

  ctx.strokeStyle = "rgba(10, 7, 10, 0.7)";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.35, y + 4);
  ctx.lineTo(x + w * 0.35, y + h);
  ctx.moveTo(x + w * 0.68, y + 4);
  ctx.lineTo(x + w * 0.68, y + h);
  ctx.stroke();

  ctx.fillStyle = "#16141a";
  ctx.fillRect(x + 1, y + h * 0.34, w * 0.45, 2.2);
  ctx.fillRect(x + 1, y + h * 0.72, w * 0.45, 2.2);
  ctx.fillStyle = "#a8874a";
  ctx.beginPath();
  ctx.arc(x + w - 4.5, y + h * 0.58, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.1;
  ctx.stroke();
  ctx.restore();
};

const drawBarrel = (ctx: CanvasRenderingContext2D, cx: number, cy: number, s = 1): void => {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = "rgba(6, 5, 10, 0.55)";
  ctx.beginPath();
  ctx.ellipse(2, 6, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#483324";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-8, -11, 16, 17, 4.5);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#1f1d24";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-7.5, -6);
  ctx.lineTo(7.5, -6);
  ctx.moveTo(-7.5, 1);
  ctx.lineTo(7.5, 1);
  ctx.stroke();

  ctx.fillStyle = "#5c422f";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, -10.5, 7, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

// ===== 4 WEATHERED GOTHIC VILLAGE BUILDINGS =====

const createTavernTexture = (): Texture =>
  bakeCanvasTexture(220, 195, 2, (ctx) => {
    const cx = 110;
    const baseY = 166;

    ctx.fillStyle = "rgba(6, 5, 10, 0.62)";
    ctx.beginPath();
    ctx.ellipse(cx + 4, baseY + 4, 88, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sooty stone chimney
    ctx.fillStyle = "#36333a";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cx + 36, baseY - 144, 22, 54, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#48444d";
    ctx.beginPath();
    ctx.roundRect(cx + 33, baseY - 148, 28, 8, 2);
    ctx.fill();
    ctx.stroke();

    // Stone foundation
    ctx.fillStyle = "#3b373c";
    ctx.beginPath();
    ctx.roundRect(cx - 72, baseY - 16, 144, 18, 2);
    ctx.fill();
    ctx.stroke();

    // Weathered aged-plaster & dark oak walls
    const wallGrad = ctx.createLinearGradient(cx - 70, baseY - 94, cx + 70, baseY - 14);
    wallGrad.addColorStop(0, "#75685a");
    wallGrad.addColorStop(0.55, "#594e45");
    wallGrad.addColorStop(1, "#3d3532");
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 70, baseY - 92, 140, 78, 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Heavy charred timber beams
    ctx.strokeStyle = "#241914";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - 70, baseY - 52);
    ctx.lineTo(cx + 70, baseY - 52);
    for (const bx of [-68, -24, 24, 68]) {
      ctx.moveTo(cx + bx, baseY - 92);
      ctx.lineTo(cx + bx, baseY - 14);
    }
    ctx.moveTo(cx - 68, baseY - 52);
    ctx.lineTo(cx - 46, baseY - 90);
    ctx.moveTo(cx + 68, baseY - 52);
    ctx.lineTo(cx + 46, baseY - 90);
    ctx.stroke();

    // Sparse, lonely candlelit windows (some dark!)
    drawWindow(ctx, cx - 56, baseY - 82, 22, 20, true, "#cf8836", "#6e3816");
    drawWindow(ctx, cx - 11, baseY - 82, 22, 20, false);
    drawWindow(ctx, cx + 34, baseY - 82, 22, 20, false);
    drawWindow(ctx, cx - 56, baseY - 42, 24, 20, false);
    drawWindow(ctx, cx + 32, baseY - 42, 24, 20, true, "#c47d2e", "#5e2e12");

    drawWoodenDoor(ctx, cx - 12, baseY - 44, 24, 44, true);

    drawWeatheredRoof(ctx, cx - 86, cx + 86, baseY - 142, baseY - 86, cx, "#1d2226", "#293036", "#53606e");

    // Hanging weathered tavern sign
    ctx.strokeStyle = "#16141a";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 70, baseY - 56);
    ctx.lineTo(cx - 94, baseY - 56);
    ctx.stroke();
    ctx.fillStyle = "#3a281d";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 94, baseY - 50, 20, 18, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#b08b46";
    ctx.beginPath();
    ctx.arc(cx - 84, baseY - 41, 4.5, 0.3, Math.PI * 1.85);
    ctx.fill();

    drawBarrel(ctx, cx - 64, baseY - 2, 0.95);
    drawBarrel(ctx, cx + 62, baseY - 1, 0.88);
  });

const createChapelTexture = (): Texture =>
  bakeCanvasTexture(196, 215, 2, (ctx) => {
    const cx = 98;
    const baseY = 186;

    ctx.fillStyle = "rgba(6, 5, 10, 0.6)";
    ctx.beginPath();
    ctx.ellipse(cx + 3, baseY + 4, 72, 19, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone bell tower
    ctx.fillStyle = "#4d4b52";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cx - 18, baseY - 150, 36, 52, 2);
    ctx.fill();
    ctx.stroke();
    // Dark belfry arch with iron bell silhouette
    drawWindow(ctx, cx - 8, baseY - 140, 16, 20, false, "", "", true);
    ctx.fillStyle = "#2b2830";
    ctx.beginPath();
    ctx.arc(cx, baseY - 129, 4.5, Math.PI, 0);
    ctx.lineTo(cx + 5.5, baseY - 123);
    ctx.lineTo(cx - 5.5, baseY - 123);
    ctx.closePath();
    ctx.fill();

    drawWeatheredRoof(ctx, cx - 25, cx + 25, baseY - 182, baseY - 148, cx, "#1a1e26", "#252b36", "#566375");

    // Weathered iron cross/spire finial
    ctx.strokeStyle = "#7a746c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, baseY - 182);
    ctx.lineTo(cx, baseY - 197);
    ctx.moveTo(cx - 4.5, baseY - 191);
    ctx.lineTo(cx + 4.5, baseY - 191);
    ctx.stroke();

    // Damp grey stone walls
    const wallGrad = ctx.createLinearGradient(cx - 56, baseY - 82, cx + 56, baseY);
    wallGrad.addColorStop(0, "#626068");
    wallGrad.addColorStop(0.6, "#4d4b54");
    wallGrad.addColorStop(1, "#35343c");
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 56, baseY - 78, 112, 78, 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Stone masonry blocks
    ctx.fillStyle = "rgba(20, 18, 24, 0.42)";
    for (const [bx, by, bw] of [
      [-48, -68, 18],
      [28, -62, 20],
      [-44, -28, 16],
      [30, -24, 18],
      [-12, -62, 16],
    ]) {
      ctx.fillRect(cx + bx, baseY + by, bw, 7);
    }

    drawWeatheredRoof(ctx, cx - 72, cx + 72, baseY - 122, baseY - 74, cx, "#1c2029", "#272d3a", "#586578");

    // Dim stained rose window
    ctx.fillStyle = "#523226";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, baseY - 94, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(196, 120, 48, 0.55)";
    ctx.beginPath();
    ctx.arc(cx, baseY - 94, 5.5, 0, Math.PI * 2);
    ctx.fill();

    drawWoodenDoor(ctx, cx - 14, baseY - 46, 28, 46, true);
    drawWindow(ctx, cx - 44, baseY - 52, 16, 28, true, "#c47d32", "#592b12", true);
    drawWindow(ctx, cx + 28, baseY - 52, 16, 28, false, "", "", true);
  });

const createApothecaryTexture = (): Texture =>
  bakeCanvasTexture(196, 178, 2, (ctx) => {
    const cx = 98;
    const baseY = 152;

    ctx.fillStyle = "rgba(6, 5, 10, 0.58)";
    ctx.beginPath();
    ctx.ellipse(cx + 2, baseY + 4, 72, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#3d3534";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.roundRect(cx - 46, baseY - 128, 18, 46, 2);
    ctx.fill();
    ctx.stroke();

    const wallGrad = ctx.createLinearGradient(cx - 56, baseY - 68, cx + 56, baseY);
    wallGrad.addColorStop(0, "#665e51");
    wallGrad.addColorStop(1, "#3f3a34");
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 56, baseY - 66, 112, 66, 3);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.strokeStyle = "#261d17";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(cx - 54, baseY - 66);
    ctx.lineTo(cx - 54, baseY);
    ctx.moveTo(cx + 54, baseY - 66);
    ctx.lineTo(cx + 54, baseY);
    ctx.moveTo(cx - 56, baseY - 36);
    ctx.lineTo(cx + 56, baseY - 36);
    ctx.stroke();

    drawWeatheredRoof(ctx, cx - 72, cx + 72, baseY - 120, baseY - 62, cx - 4, "#1a2623", "#243530", "#4d6b61");

    // Only 1 dim warm candle window (no bright cyan potion glow!)
    drawWindow(ctx, cx - 44, baseY - 46, 22, 22, false);
    drawWindow(ctx, cx + 22, baseY - 46, 22, 22, true, "#c47d34", "#5c2e14");
    drawWoodenDoor(ctx, cx - 11, baseY - 42, 22, 42, true);
  });

const createSmithyTexture = (): Texture =>
  bakeCanvasTexture(210, 178, 2, (ctx) => {
    const cx = 105;
    const baseY = 152;

    ctx.fillStyle = "rgba(6, 5, 10, 0.58)";
    ctx.beginPath();
    ctx.ellipse(cx + 3, baseY + 4, 80, 19, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#3a363c";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cx + 26, baseY - 134, 28, 60, 2);
    ctx.fill();
    ctx.stroke();

    const wallGrad = ctx.createLinearGradient(cx - 64, baseY - 68, cx + 64, baseY);
    wallGrad.addColorStop(0, "#544339");
    wallGrad.addColorStop(1, "#332924");
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 64, baseY - 68, 128, 68, 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Dying ember forge hearth (deep crimson-orange coals, restrained!)
    ctx.save();
    ctx.fillStyle = "#191518";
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

    const fg = ctx.createRadialGradient(cx + 24, baseY - 9, 2, cx + 24, baseY - 9, 16);
    fg.addColorStop(0, "#e88830");
    fg.addColorStop(0.55, "#9c3016");
    fg.addColorStop(1, "#260f0c");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(cx + 24, baseY - 6, 13, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawWoodenDoor(ctx, cx - 44, baseY - 42, 22, 42, false);
    drawWindow(ctx, cx - 16, baseY - 46, 16, 18, false);

    drawWeatheredRoof(ctx, cx - 78, cx + 78, baseY - 118, baseY - 64, cx, "#2b1d22", "#3b282e", "#6e555e");

    // Iron anvil
    ctx.fillStyle = "#2a2d36";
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
  });

// ===== 4 DARK HORROR LANDMARKS =====

const createWolfDenTexture = (): Texture =>
  bakeCanvasTexture(230, 150, 2, (ctx) => {
    const cx = 115;
    const baseY = 124;

    ctx.fillStyle = "rgba(4, 3, 8, 0.65)";
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 4, 92, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    // Jagged craggy cliff rocks framing cavern mouth
    const rockGrad = ctx.createLinearGradient(cx - 80, baseY - 102, cx + 80, baseY);
    rockGrad.addColorStop(0, "#3b3e47");
    rockGrad.addColorStop(0.55, "#282a33");
    rockGrad.addColorStop(1, "#181a21");
    ctx.fillStyle = rockGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(cx - 88, baseY);
    ctx.lineTo(cx - 76, baseY - 54);
    ctx.lineTo(cx - 46, baseY - 90);
    ctx.lineTo(cx - 12, baseY - 104);
    ctx.lineTo(cx + 22, baseY - 98);
    ctx.lineTo(cx + 58, baseY - 80);
    ctx.lineTo(cx + 82, baseY - 42);
    ctx.lineTo(cx + 88, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sharp chiseled rock crags & cold slate edge highlights
    ctx.fillStyle = "rgba(110, 124, 142, 0.16)";
    ctx.beginPath();
    ctx.moveTo(cx - 74, baseY - 54);
    ctx.lineTo(cx - 46, baseY - 90);
    ctx.lineTo(cx - 12, baseY - 104);
    ctx.lineTo(cx - 24, baseY - 68);
    ctx.lineTo(cx - 52, baseY - 46);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(10, 9, 14, 0.72)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 44, baseY - 88);
    ctx.lineTo(cx - 32, baseY - 54);
    ctx.moveTo(cx + 46, baseY - 76);
    ctx.lineTo(cx + 34, baseY - 48);
    ctx.stroke();

    // Pitch-black gaping cave maw
    ctx.fillStyle = "#040307";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(cx - 42, baseY);
    ctx.lineTo(cx - 38, baseY - 42);
    ctx.quadraticCurveTo(cx - 22, baseY - 70, cx, baseY - 68);
    ctx.quadraticCurveTo(cx + 28, baseY - 70, cx + 38, baseY - 40);
    ctx.lineTo(cx + 42, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Menacing slanted glowing crimson predator eyes staring out of the void!
    const eyeGlow = ctx.createRadialGradient(cx, baseY - 36, 2, cx, baseY - 36, 28);
    eyeGlow.addColorStop(0, "rgba(218, 42, 42, 0.32)");
    eyeGlow.addColorStop(1, "rgba(180, 20, 20, 0)");
    ctx.fillStyle = eyeGlow;
    ctx.fillRect(cx - 32, baseY - 64, 64, 52);

    ctx.fillStyle = "#e83c3c";
    // Left angled predator eye
    ctx.beginPath();
    ctx.moveTo(cx - 17, baseY - 40);
    ctx.quadraticCurveTo(cx - 10, baseY - 39, cx - 5, baseY - 34);
    ctx.quadraticCurveTo(cx - 11, baseY - 32, cx - 17, baseY - 40);
    ctx.fill();
    // Right angled predator eye
    ctx.beginPath();
    ctx.moveTo(cx + 17, baseY - 40);
    ctx.quadraticCurveTo(cx + 10, baseY - 39, cx + 5, baseY - 34);
    ctx.quadraticCurveTo(cx + 11, baseY - 32, cx + 17, baseY - 40);
    ctx.fill();

    // Bright hot inner glint in eyes
    ctx.fillStyle = "#ffae78";
    ctx.beginPath();
    ctx.arc(cx - 10, baseY - 36.2, 1.4, 0, Math.PI * 2);
    ctx.arc(cx + 10, baseY - 36.2, 1.4, 0, Math.PI * 2);
    ctx.fill();
  });

const createMasonLodgeTexture = (): Texture =>
  bakeCanvasTexture(172, 162, 2, (ctx) => {
    const cx = 86;
    const baseY = 138;

    ctx.fillStyle = "rgba(6, 5, 10, 0.58)";
    ctx.beginPath();
    ctx.ellipse(cx + 2, baseY + 4, 62, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    const g = ctx.createLinearGradient(cx - 50, baseY - 72, cx + 50, baseY);
    g.addColorStop(0, "#5c5960");
    g.addColorStop(1, "#393740");
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cx - 50, baseY - 72, 100, 72, 2);
    ctx.fill();
    ctx.stroke();

    for (const px of [-30, 22]) {
      ctx.fillStyle = "#6c6970";
      ctx.beginPath();
      ctx.roundRect(cx + px, baseY - 64, 10, 64, 1.5);
      ctx.fill();
      ctx.stroke();
    }

    drawWoodenDoor(ctx, cx - 14, baseY - 44, 28, 44, true);
    drawWeatheredRoof(ctx, cx - 64, cx + 64, baseY - 114, baseY - 68, cx, "#1a2824", "#243832", "#4e6e62");

    // Tarnished bronze Mason Compass & Square emblem
    ctx.strokeStyle = "#b89652";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, baseY - 100);
    ctx.lineTo(cx - 10, baseY - 82);
    ctx.moveTo(cx, baseY - 100);
    ctx.lineTo(cx + 10, baseY - 82);
    ctx.moveTo(cx - 9, baseY - 88);
    ctx.lineTo(cx, baseY - 79);
    ctx.lineTo(cx + 9, baseY - 88);
    ctx.stroke();
  });

const createShadowWoodsTexture = (): Texture =>
  bakeCanvasTexture(184, 178, 2, (ctx) => {
    const cx = 92;
    const baseY = 154;

    ctx.fillStyle = "rgba(4, 3, 8, 0.6)";
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 4, 66, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gnarled skeletal dead-oak arch (zero puffy cartoon balls!)
    ctx.fillStyle = "#231e24";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 52, baseY);
    ctx.quadraticCurveTo(cx - 58, baseY - 66, cx - 14, baseY - 98);
    ctx.quadraticCurveTo(cx + 34, baseY - 112, cx + 50, baseY - 58);
    ctx.lineTo(cx + 60, baseY);
    ctx.lineTo(cx + 36, baseY);
    ctx.quadraticCurveTo(cx + 32, baseY - 56, cx + 2, baseY - 72);
    ctx.quadraticCurveTo(cx - 28, baseY - 64, cx - 28, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sharp twisted claw branches reaching upward
    const drawBranch = (pts: Array<[number, number]>, width: number) => {
      ctx.strokeStyle = INK;
      ctx.lineWidth = width + 2.4;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(cx + x, baseY + y) : ctx.lineTo(cx + x, baseY + y)));
      ctx.stroke();
      ctx.strokeStyle = "#2c252e";
      ctx.lineWidth = width;
      ctx.stroke();
    };
    drawBranch([[-36, -78], [-58, -102], [-74, -124]], 5);
    drawBranch([[-58, -102], [-50, -132]], 3);
    drawBranch([[-12, -96], [-22, -128], [-10, -148]], 4.5);
    drawBranch([[18, -94], [48, -118], [68, -138]], 5);
    drawBranch([[48, -118], [40, -144]], 3);
    drawBranch([[38, -74], [66, -86], [78, -100]], 3.5);

    // Faint hollow watching glint in shadows
    ctx.fillStyle = "#947aa8";
    ctx.beginPath();
    ctx.arc(cx + 16, baseY - 28, 1.8, 0, Math.PI * 2);
    ctx.arc(cx + 24, baseY - 28, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Small rusted iron lantern hanging weakly from arch
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 4, baseY - 73);
    ctx.lineTo(cx - 4, baseY - 56);
    ctx.stroke();
    ctx.fillStyle = "#c99248";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(cx - 7.5, baseY - 56, 7, 10, 2);
    ctx.fill();
    ctx.stroke();
  });

const createOmenShrineTexture = (): Texture =>
  bakeCanvasTexture(156, 126, 2, (ctx) => {
    const cx = 78;
    const baseY = 102;

    ctx.fillStyle = "rgba(4, 3, 8, 0.58)";
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 3, 56, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cracked weathered dark standing monoliths ("tooth crystals")
    const drawStone = (sx: number, sy: number, sw: number, sh: number, tilt: number) => {
      ctx.save();
      ctx.translate(cx + sx, baseY + sy);
      ctx.rotate(tilt);
      const sg = ctx.createLinearGradient(-sw / 2, -sh, sw / 2, 0);
      sg.addColorStop(0, "#515161");
      sg.addColorStop(0.55, "#363644");
      sg.addColorStop(1, "#20202b");
      ctx.fillStyle = sg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-sw * 0.5, 0);
      ctx.lineTo(-sw * 0.44, -sh * 0.72);
      ctx.lineTo(-sw * 0.16, -sh * 0.92);
      ctx.lineTo(0, -sh);
      ctx.lineTo(sw * 0.24, -sh * 0.86);
      ctx.lineTo(sw * 0.44, -sh * 0.68);
      ctx.lineTo(sw * 0.48, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cracks & cold spectral carved rune
      ctx.strokeStyle = "#9c7ec9";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -sh * 0.74);
      ctx.lineTo(0, -sh * 0.24);
      ctx.moveTo(-sw * 0.18, -sh * 0.56);
      ctx.lineTo(sw * 0.18, -sh * 0.42);
      ctx.stroke();
      ctx.restore();
    };

    drawStone(-34, -4, 20, 50, -0.15);
    drawStone(34, -4, 20, 48, 0.15);
    drawStone(0, -14, 24, 62, 0);

    // Cracked stone ritual altar basin
    ctx.fillStyle = "#373540";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 14, baseY);
    ctx.lineTo(cx - 18, baseY - 15);
    ctx.lineTo(cx + 18, baseY - 15);
    ctx.lineTo(cx + 14, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#9f78d4";
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 15, 11, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  });

// ===== SERIOUS, EERIE DARK-FANTASY WOODLAND TREES (ZERO CARTOON PUFF TREES!) =====

/** Tall asymmetric jagged dark spruce with hanging ragged boughs */
const createDarkSpruceTexture = (seed: number): Texture =>
  bakeCanvasTexture(124, 174, 2, (ctx) => {
    const rand = createRandom(seed);
    const cx = 62;
    const baseY = 156;
    const lean = (rand() - 0.5) * 10;

    // Ground shadow
    ctx.fillStyle = "rgba(4, 4, 8, 0.55)";
    ctx.beginPath();
    ctx.ellipse(cx + 3, baseY + 2, 30, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crooked dark weathered trunk + dead lower branch snags
    ctx.fillStyle = "#261c18";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 8, baseY);
    ctx.quadraticCurveTo(cx - 4 + lean * 0.2, baseY - 32, cx - 2 + lean * 0.5, baseY - 82);
    ctx.lineTo(cx + 3 + lean * 0.5, baseY - 82);
    ctx.quadraticCurveTo(cx + 5 + lean * 0.2, baseY - 32, cx + 9, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Jagged dead lower snag
    ctx.strokeStyle = "#261c18";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 3, baseY - 22);
    ctx.lineTo(cx - 20, baseY - 30);
    ctx.moveTo(cx + 4, baseY - 30);
    ctx.lineTo(cx + 18, baseY - 36);
    ctx.stroke();

    // 6 irregular, ragged serrated evergreen tiers (asymmetric & haunting!)
    const tiers = 6;
    for (let t = 0; t < tiers; t += 1) {
      const f = t / (tiers - 1);
      const ty = baseY - 32 - f * 84;
      const tx = cx + lean * f;
      const wL = (36 - f * 24) * (0.88 + rand() * 0.28);
      const wR = (36 - f * 24) * (0.88 + rand() * 0.28);
      const h = 28 - f * 6;

      ctx.beginPath();
      ctx.moveTo(tx, ty - h);
      // Right jagged drooping edge
      ctx.lineTo(tx + wR * 0.45, ty - h * 0.42);
      ctx.lineTo(tx + wR * 0.72, ty - h * 0.25);
      ctx.lineTo(tx + wR, ty + 4);
      // Jagged serrated needles underside
      ctx.lineTo(tx + wR * 0.62, ty - 2);
      ctx.lineTo(tx + wR * 0.42, ty + 8);
      ctx.lineTo(tx + wR * 0.14, ty - 1);
      ctx.lineTo(tx - wL * 0.08, ty + 7);
      ctx.lineTo(tx - wL * 0.38, ty - 2);
      ctx.lineTo(tx - wL * 0.64, ty + 6);
      ctx.lineTo(tx - wL, ty + 3);
      // Left jagged drooping edge
      ctx.lineTo(tx - wL * 0.68, ty - h * 0.28);
      ctx.lineTo(tx - wL * 0.42, ty - h * 0.48);
      ctx.closePath();

      const grad = ctx.createLinearGradient(tx - wL, ty - h, tx + wR, ty + 6);
      grad.addColorStop(0, t >= 3 ? "#273834" : "#1c2b28");
      grad.addColorStop(0.5, "#14201e");
      grad.addColorStop(1, "#0b1213");
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.1;
      ctx.stroke();
    }
  });

/** Gnarled skeletal deadwood tree with sharp crooked bare limbs */
const createGnarledDeadTreeTexture = (seed: number): Texture =>
  bakeCanvasTexture(132, 160, 2, (ctx) => {
    const rand = createRandom(seed);
    const cx = 66;
    const baseY = 144;
    const flip = rand() > 0.5 ? 1 : -1;

    ctx.fillStyle = "rgba(4, 4, 8, 0.52)";
    ctx.beginPath();
    ctx.ellipse(cx + 2, baseY + 2, 28, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Knotted roots & twisted trunk
    ctx.fillStyle = "#262124";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 14, baseY + 2);
    ctx.quadraticCurveTo(cx - 6, baseY - 22, cx - 7 * flip, baseY - 58);
    ctx.lineTo(cx + 5 * flip, baseY - 58);
    ctx.quadraticCurveTo(cx + 7, baseY - 22, cx + 15, baseY + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const limb = (pts: Array<[number, number]>, width: number) => {
      ctx.strokeStyle = INK;
      ctx.lineWidth = width + 2.4;
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        const px = cx + x * flip;
        const py = baseY + y;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.strokeStyle = "#2f292e";
      ctx.lineWidth = width;
      ctx.stroke();
    };

    limb([[-4, -54], [-22, -84], [-42, -104], [-52, -120]], 5.2);
    limb([[-22, -84], [-16, -112], [-24, -128]], 3.2);
    limb([[-34, -96], [-48, -94]], 2.2);
    limb([[2, -56], [14, -88], [34, -114], [46, -130]], 4.8);
    limb([[14, -88], [6, -120], [12, -136]], 3);
    limb([[26, -102], [48, -98]], 2.4);
    limb([[4, -46], [28, -64], [42, -74]], 3.2);
  });

// ===== WEATHERED STORYTELLING PROPS =====

const createDimIronPostTexture = (): Texture =>
  bakeCanvasTexture(50, 92, 2, (ctx) => {
    const cx = 25;
    const baseY = 82;

    ctx.fillStyle = "rgba(4, 4, 8, 0.5)";
    ctx.beginPath();
    ctx.ellipse(cx + 2, baseY + 2, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#36333a";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 6, baseY - 8, 12, 9, 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(cx, baseY - 7);
    ctx.lineTo(cx, baseY - 62);
    ctx.quadraticCurveTo(cx, baseY - 71, cx + 10, baseY - 69);
    ctx.stroke();
    ctx.strokeStyle = "#2b2c36";
    ctx.lineWidth = 2;
    ctx.stroke();

    const lx = cx + 10;
    const ly = baseY - 58;
    ctx.fillStyle = "#d99b43";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(lx - 4, ly - 4, 8, 11, 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#1d1d26";
    ctx.beginPath();
    ctx.moveTo(lx - 6, ly - 3);
    ctx.lineTo(lx, ly - 9);
    ctx.lineTo(lx + 6, ly - 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

const createLogBenchTexture = (): Texture =>
  bakeCanvasTexture(68, 34, 2, (ctx) => {
    const cx = 34;
    const cy = 20;

    ctx.fillStyle = "rgba(6, 5, 10, 0.55)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 6, 28, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#281b14";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(cx - 21, cy, 7, 8);
    ctx.strokeRect(cx - 21, cy, 7, 8);
    ctx.fillRect(cx + 14, cy, 7, 8);
    ctx.strokeRect(cx + 14, cy, 7, 8);

    const lg = ctx.createLinearGradient(cx, cy - 8, cx, cy + 5);
    lg.addColorStop(0, "#5c4230");
    lg.addColorStop(0.6, "#402c20");
    lg.addColorStop(1, "#291c14");
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.roundRect(cx - 26, cy - 7, 52, 12, 4);
    ctx.fill();
    ctx.stroke();
  });

const createFenceTexture = (): Texture =>
  bakeCanvasTexture(80, 38, 2, (ctx) => {
    ctx.fillStyle = "rgba(6, 5, 10, 0.45)";
    ctx.beginPath();
    ctx.ellipse(40, 32, 34, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#453328";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    for (const ry of [12, 21]) {
      ctx.beginPath();
      ctx.roundRect(6, ry, 68, 5, 1.5);
      ctx.fill();
      ctx.stroke();
    }
    for (const px of [10, 38, 66]) {
      ctx.fillStyle = "#36271e";
      ctx.beginPath();
      ctx.roundRect(px - 3.5, 6, 7, 25, 1.5);
      ctx.fill();
      ctx.stroke();
    }
  });

const createMossyBoulderTexture = (): Texture =>
  bakeCanvasTexture(56, 40, 2, (ctx) => {
    ctx.fillStyle = "rgba(4, 4, 8, 0.52)";
    ctx.beginPath();
    ctx.ellipse(28, 32, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    const g = ctx.createLinearGradient(10, 8, 44, 32);
    g.addColorStop(0, "#4c4c57");
    g.addColorStop(0.6, "#34343d");
    g.addColorStop(1, "#202029");
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(8, 30);
    ctx.lineTo(13, 14);
    ctx.lineTo(27, 9);
    ctx.lineTo(43, 15);
    ctx.lineTo(48, 28);
    ctx.quadraticCurveTo(28, 34, 8, 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#263b30";
    ctx.beginPath();
    ctx.ellipse(24, 15, 9, 3.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
  });

// ===== HERO CENTERPIECES: CARD TABLE & NATURAL MULTI-TONGUED ROARING CAMPFIRE =====

const createCardTableProp = (): WorldProp => {
  const tex = bakeCanvasTexture(114, 82, 2, (ctx) => {
    const cx = 57;
    const cy = 50;

    ctx.fillStyle = "rgba(6, 4, 10, 0.62)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 16, 46, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#291a12";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    for (const lx of [-32, 24]) {
      ctx.beginPath();
      ctx.roundRect(cx + lx, cy - 2, 8, 18, 2);
      ctx.fill();
      ctx.stroke();
    }

    const tg = ctx.createLinearGradient(cx, cy - 22, cx, cy + 6);
    tg.addColorStop(0, "#593b27");
    tg.addColorStop(1, "#332015");
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.roundRect(cx - 42, cy - 22, 84, 28, 7);
    ctx.fill();
    ctx.stroke();

    // Dried-blood cloth runner & antique bronze trim
    ctx.fillStyle = "#4d1a22";
    ctx.strokeStyle = "#b89046";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 32, cy - 20, 64, 24, 3);
    ctx.fill();
    ctx.stroke();

    const cards = [
      { x: -20, y: -9, rot: -0.14 },
      { x: 0, y: -11, rot: 0 },
      { x: 20, y: -9, rot: 0.14 },
    ];
    cards.forEach((c) => {
      ctx.save();
      ctx.translate(cx + c.x, cy + c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = "rgba(6, 4, 10, 0.55)";
      ctx.fillRect(-7, -7, 15, 19);
      ctx.fillStyle = "#1b141e";
      ctx.strokeStyle = "#c99c4e";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-7.5, -9.5, 15, 19, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#c99c4e";
      ctx.beginPath();
      ctx.moveTo(0, -4.5);
      ctx.lineTo(3.2, 0);
      ctx.lineTo(0, 4.5);
      ctx.lineTo(-3.2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // Melted tallow candle on right corner
    ctx.fillStyle = "#d9cbb0";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(cx + 31, cy - 25, 5.5, 12, 1.5);
    ctx.fill();
    ctx.stroke();
  });

  const node = new Container();
  const sprite = new Sprite(tex);
  sprite.anchor.set(0.5, 0.82);
  sprite.width = 114;
  sprite.height = 82;
  node.addChild(sprite);

  const candleFlame = new Graphics()
    .circle(0, 0, 7)
    .fill({ color: 0xe89438, alpha: 0.28 })
    .ellipse(0, -1, 2.2, 4)
    .fill({ color: 0xffdf8a });
  candleFlame.blendMode = "add";
  candleFlame.position.set(34, -43);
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

interface FlameTongue {
  g: Graphics;
  baseX: number;
  baseY: number;
  speed: number;
  phase: number;
  swayAmp: number;
  stretchAmp: number;
}

const createCampfireProp = (): WorldProp => {
  const pitTex = bakeCanvasTexture(136, 86, 2, (ctx) => {
    const cx = 68;
    const cy = 50;

    // Deep soot ring & shadow
    ctx.fillStyle = "rgba(4, 3, 8, 0.68)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 5, 54, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing molten coal bed
    const coalGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 34);
    coalGrad.addColorStop(0, "#ffaa3b");
    coalGrad.addColorStop(0.48, "#cc3f14");
    coalGrad.addColorStop(0.82, "#4a160e");
    coalGrad.addColorStop(1, "#180f0e");
    ctx.fillStyle = coalGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 35, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // 12 Rough soot-stained hearth stones
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const sx = cx + Math.cos(a) * 39;
      const sy = cy + Math.sin(a) * 17;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = i % 2 === 0 ? "#4c474d" : "#3a363d";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Warm orange firelight rim on inner side of each stone
      ctx.fillStyle = "rgba(255, 148, 52, 0.42)";
      ctx.beginPath();
      ctx.ellipse(-Math.cos(a) * 3.5, -Math.sin(a) * 2.2 - 1, 5.5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Stacked charred firewood logs at natural crossing angles
    for (const [ox, oy, rot, len, col] of [
      [-4, 2, 0.42, 48, "#2b1b13"],
      [4, 1, -0.38, 48, "#382317"],
      [0, -2, 0.12, 44, "#241610"],
      [-8, -4, -0.62, 34, "#332016"],
      [8, -4, 0.58, 34, "#2a1911"],
    ] as const) {
      ctx.save();
      ctx.translate(cx + ox, cy + oy);
      ctx.rotate(rot);
      ctx.fillStyle = col;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.roundRect(-len / 2, -4, len, 8, 3.5);
      ctx.fill();
      ctx.stroke();
      // Glowing glowing ember cracks along charred wood
      ctx.strokeStyle = "#ff661c";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-len * 0.25, 0);
      ctx.lineTo(len * 0.15, 0.5);
      ctx.stroke();
      ctx.restore();
    }
  });

  const node = new Container();
  const pitSprite = new Sprite(pitTex);
  pitSprite.anchor.set(0.5, 0.62);
  pitSprite.width = 136;
  pitSprite.height = 86;
  node.addChild(pitSprite);

  // Soft warm pulsing bounce glow around the bonfire pit
  const glowTex = bakeCanvasTexture(260, 175, 1, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255, 172, 68, 0.52)");
    g.addColorStop(0.36, "rgba(232, 102, 28, 0.26)");
    g.addColorStop(0.72, "rgba(176, 48, 16, 0.08)");
    g.addColorStop(1, "rgba(176, 48, 16, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const warmGlow = new Sprite(glowTex);
  warmGlow.anchor.set(0.5);
  warmGlow.blendMode = "add";
  warmGlow.position.set(0, -6);
  node.addChild(warmGlow);

  // Helper: wavy organic licking flame tongue (asymmetric S-curve!)
  const drawOrganicFlame = (w: number, h: number, color: number, curveBias: number, alpha = 1): Graphics => {
    const g = new Graphics();
    g.moveTo(-w, 0)
      .bezierCurveTo(-w * 1.15, -h * 0.34, -w * 0.25 + curveBias * 0.5, -h * 0.66, curveBias, -h)
      .bezierCurveTo(w * 0.45 + curveBias * 0.4, -h * 0.62, w * 1.12, -h * 0.32, w, 0)
      .quadraticCurveTo(0, w * 0.38, -w, 0)
      .fill({ color, alpha });
    return g;
  };

  // 11 layered, wild, natural dancing flame tongues!
  const tongueConfigs = [
    // Deep crimson/blood-orange back & side licks
    { x: -16, y: -1, w: 12, h: 42, c: 0xb82b18, bias: -8, speed: 7.4, phase: 0.2, sway: 0.16, stretch: 0.18 },
    { x: 16, y: -1, w: 12, h: 40, c: 0xb82b18, bias: 9, speed: 8.1, phase: 1.5, sway: 0.16, stretch: 0.2 },
    { x: 0, y: -2, w: 22, h: 62, c: 0xc93518, bias: -3, speed: 6.4, phase: 0.8, sway: 0.11, stretch: 0.15 },
    // Vivid burnt-orange mid flames
    { x: -12, y: 0, w: 10, h: 46, c: 0xe85a1a, bias: -6, speed: 9.2, phase: 2.1, sway: 0.15, stretch: 0.22 },
    { x: 11, y: 0, w: 11, h: 49, c: 0xeb631c, bias: 7, speed: 8.6, phase: 3.4, sway: 0.15, stretch: 0.22 },
    { x: -2, y: -1, w: 16, h: 58, c: 0xf5741e, bias: 4, speed: 7.8, phase: 0.4, sway: 0.12, stretch: 0.17 },
    // Bright amber leaping inner forks
    { x: -7, y: 1, w: 8, h: 38, c: 0xff9f29, bias: -4, speed: 10.6, phase: 1.9, sway: 0.17, stretch: 0.24 },
    { x: 7, y: 1, w: 8, h: 41, c: 0xffa82e, bias: 5, speed: 11.2, phase: 4.1, sway: 0.17, stretch: 0.24 },
    { x: 0, y: 1, w: 12, h: 48, c: 0xffbb38, bias: -2, speed: 9.5, phase: 2.7, sway: 0.12, stretch: 0.18 },
    // Hot yellow-white core tongues
    { x: -3, y: 2, w: 6, h: 26, c: 0xffe47a, bias: -1, speed: 12.2, phase: 0.9, sway: 0.1, stretch: 0.16 },
    { x: 2, y: 2, w: 7, h: 30, c: 0xfff3b8, bias: 2, speed: 13.0, phase: 3.0, sway: 0.1, stretch: 0.18 },
  ];

  const tongues: FlameTongue[] = tongueConfigs.map((cfg) => {
    const g = drawOrganicFlame(cfg.w, cfg.h, cfg.c, cfg.bias);
    g.position.set(cfg.x, cfg.y);
    node.addChild(g);
    return {
      g,
      baseX: cfg.x,
      baseY: cfg.y,
      speed: cfg.speed,
      phase: cfg.phase,
      swayAmp: cfg.sway,
      stretchAmp: cfg.stretch,
    };
  });

  // 6 detaching fiery wisps that leap off the top of the bonfire
  const rand = createRandom(4242);
  const flameWisps = Array.from({ length: 6 }, () => {
    const g = drawOrganicFlame(4.2, 13, 0xff962b, (rand() - 0.5) * 4, 0.85);
    g.blendMode = "add";
    node.addChild(g);
    return {
      g,
      phase: rand(),
      speed: 0.72 + rand() * 0.45,
      ox: (rand() - 0.5) * 20,
      drift: (rand() - 0.5) * 24,
    };
  });

  // 28 rising glowing sparks & embers
  const embers = Array.from({ length: 28 }, () => {
    const g = new Graphics()
      .circle(0, 0, 1.3 + rand() * 1.5)
      .fill({ color: rand() > 0.35 ? 0xffc654 : 0xff6b24 });
    g.blendMode = "add";
    node.addChild(g);
    return {
      g,
      phase: rand(),
      speed: 0.24 + rand() * 0.28,
      ox: (rand() - 0.5) * 22,
      drift: (rand() - 0.5) * 68,
      amp: 6 + rand() * 10,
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
        0.24 * Math.sin(elapsed * 9.3) +
        0.16 * Math.sin(elapsed * 15.1 + 1.2) +
        0.1 * Math.sin(elapsed * 24.7);

      const scaleMod = lerp(1, 0.82, nightT);
      warmGlow.alpha = (0.8 + flicker * 0.38) * lerp(1, 0.55, dayT) * lerp(1, 0.62, nightT);
      warmGlow.scale.set(1 + 0.05 * Math.sin(elapsed * 5.8));

      tongues.forEach((t) => {
        const w = Math.sin(elapsed * t.speed + t.phase);
        const h = Math.sin(elapsed * (t.speed * 1.27) + t.phase * 1.4);
        t.g.scale.set((1 + 0.09 * w) * scaleMod, (1 + t.stretchAmp * h) * scaleMod);
        t.g.skew.x = t.swayAmp * Math.sin(elapsed * (t.speed * 0.72) + t.phase * 2.1);
        t.g.x = t.baseX + Math.sin(elapsed * (t.speed * 0.6) + t.phase) * 1.6;
      });

      flameWisps.forEach((fw) => {
        const t = (elapsed * fw.speed + fw.phase) % 1;
        fw.g.position.set(fw.ox + fw.drift * t + Math.sin(t * 9 + fw.phase * 8) * 3, -36 - t * 44);
        fw.g.scale.set((1 - t * 0.75) * scaleMod, (0.9 + t * 0.4) * (1 - t * 0.65) * scaleMod);
        fw.g.alpha = Math.sin(t * Math.PI) * 0.82;
      });

      embers.forEach((e) => {
        const t = (elapsed * e.speed + e.phase) % 1;
        e.g.position.set(e.ox + Math.sin(t * 7 + e.phase * 12) * e.amp + e.drift * t, -18 - t * 150);
        e.g.alpha = Math.sin(t * Math.PI) * lerp(0.95, 0.55, nightT);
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
              sprite.skew.x = Math.sin(elapsed * 1.15 + swayPhase) * swayAmount;
            }
          : undefined,
    });
    return node;
  };

  // --- 1. Hero Centerpieces (Campfire dominates the night!) ---
  props.push(createCardTableProp());
  props.push(createCampfireProp());
  lights.push(
    { x: CX, y: CY + 6, radius: 340, color: "#ff9b3d", intensity: 1.0, flicker: 0.16, phase: 0, kind: "fire" },
    { x: CX + 34, y: CY - 105, radius: 55, color: "#e8a84a", intensity: 0.35, flicker: 0.12, phase: 1.8, kind: "lamp" },
  );

  // --- 2. Four Weathered Gothic Village Buildings (dim sparse candle windows) ---
  const tavernTex = createTavernTexture();
  addStaticSprite(tavernTex, 265, 224, 220, 195, 0.86, 0.96);
  lights.push({ x: 252, y: 185, radius: 115, color: "#d98434", intensity: 0.38, flicker: 0.08, phase: 0.7, kind: "window" });
  chimneys.push({ x: 308, y: 74 });

  const chapelTex = createChapelTexture();
  addStaticSprite(chapelTex, 940, 222, 196, 215, 0.87, 0.95);
  lights.push({ x: 922, y: 182, radius: 100, color: "#cc7d32", intensity: 0.32, flicker: 0.06, phase: 1.4, kind: "window" });

  const apothecaryTex = createApothecaryTexture();
  addStaticSprite(apothecaryTex, 245, 650, 196, 178, 0.86, 0.95);
  lights.push({ x: 278, y: 612, radius: 95, color: "#c47930", intensity: 0.32, flicker: 0.07, phase: 3.1, kind: "window" });
  chimneys.push({ x: 210, y: 525 });

  const smithyTex = createSmithyTexture();
  addStaticSprite(smithyTex, 955, 648, 210, 178, 0.86, 0.95);
  lights.push({ x: 978, y: 625, radius: 120, color: "#d45c20", intensity: 0.45, flicker: 0.16, phase: 4.0, kind: "forge" });
  chimneys.push({ x: 988, y: 518 });

  // --- 3. Four Gameplay Landmarks ---
  const wolfDenTex = createWolfDenTexture();
  addStaticSprite(wolfDenTex, 600, 146, 230, 150, 0.84, 0.98);
  lights.push({ x: 600, y: 114, radius: 96, color: "#d63333", intensity: 0.42, flicker: 0.12, phase: 2.1, kind: "shrine" });

  const masonTex = createMasonLodgeTexture();
  addStaticSprite(masonTex, 132, 428, 172, 162, 0.86, 0.94);

  const shadowWoodsTex = createShadowWoodsTexture();
  addStaticSprite(shadowWoodsTex, 1068, 428, 184, 178, 0.86, 0.96);
  lights.push({ x: 1062, y: 382, radius: 72, color: "#c4843a", intensity: 0.28, flicker: 0.1, phase: 5.0, kind: "lamp" });

  const omenShrineTex = createOmenShrineTexture();
  addStaticSprite(omenShrineTex, 600, 720, 156, 126, 0.84, 0.96);
  // Restrained eerie cold-violet spectral flame
  const omenFlame = new Graphics()
    .circle(0, 0, 12)
    .fill({ color: 0x9b6ed9, alpha: 0.24 })
    .poly([-6, 0, 0, -18, 6, 0])
    .fill({ color: 0xb18ae6 })
    .poly([-3, 0, 0, -10, 3, 0])
    .fill({ color: 0xe6d4ff });
  omenFlame.blendMode = "add";
  omenFlame.position.set(600, 704);
  props.push({
    node: omenFlame,
    sortY: 721,
    update: (elapsed) => {
      omenFlame.scale.set(0.94 + 0.08 * Math.sin(elapsed * 7.6), 0.92 + 0.14 * Math.sin(elapsed * 10.8));
    },
  });
  lights.push({ x: 600, y: 698, radius: 112, color: "#9e7ad9", intensity: 0.44, flicker: 0.12, phase: 1.1, kind: "shrine" });

  // --- 4. Just 2 distant dim iron lantern posts (removed the 6 bright plaza lamps!) ---
  const postTex = createDimIronPostTexture();
  const postCoords: Array<[number, number]> = [
    [426, 232],
    [774, 232],
  ];
  postCoords.forEach(([lx, ly], idx) => {
    addStaticSprite(postTex, lx, ly, 50, 92, 0.88, 0.92);
    lights.push({
      x: lx + 9,
      y: ly - 52,
      radius: 78,
      color: "#d9923d",
      intensity: 0.34,
      flicker: 0.1,
      phase: idx * 1.9,
      kind: "lamp",
    });
  });

  // --- 5. Log Benches around the campfire ---
  const benchTex = createLogBenchTexture();
  addStaticSprite(benchTex, CX - 118, CY + 48, 68, 34, 0.65, 0.95);
  addStaticSprite(benchTex, CX + 118, CY + 48, 68, 34, 0.65, 0.95);
  addStaticSprite(benchTex, CX, CY + 112, 68, 34, 0.65, 0.95);

  // --- 6. Weathered Fences & Craggy Boulders ---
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
    [486, 162, 0.9],
    [716, 165, 0.82],
    [225, 318, 0.85],
    [975, 322, 0.92],
    [215, 535, 0.82],
    [985, 535, 0.88],
    [510, 695, 0.78],
    [695, 698, 0.85],
  ] as const) {
    addStaticSprite(boulderTex, bx, by, 56, 40, 0.8, sc);
  }

  // --- 7. Serious, Haunting Dark-Fantasy Woodland (Ragged Spruces + Gnarled Deadwood!) ---
  const spruceTextures = [
    createDarkSpruceTexture(101),
    createDarkSpruceTexture(202),
    createDarkSpruceTexture(303),
    createDarkSpruceTexture(404),
  ];
  const deadTextures = [
    createGnarledDeadTreeTexture(505),
    createGnarledDeadTreeTexture(606),
    createGnarledDeadTreeTexture(707),
  ];
  const rand = createRandom(8842);

  const treeSpots: Array<[number, number, number, "spruce" | "dead"]> = [
    // Top-left woods
    [76, 118, 1.15, "spruce"],
    [136, 94, 1.05, "dead"],
    [188, 108, 0.96, "spruce"],
    [64, 206, 1.12, "spruce"],
    [120, 260, 0.98, "dead"],
    [62, 318, 1.16, "spruce"],
    // North forest flanking Wolf Den
    [392, 126, 1.08, "spruce"],
    [446, 100, 1.18, "spruce"],
    [488, 122, 0.92, "dead"],
    [714, 120, 0.94, "dead"],
    [756, 98, 1.16, "spruce"],
    [814, 126, 1.02, "spruce"],
    // Top-right woods
    [1046, 108, 1.1, "spruce"],
    [1112, 102, 1.12, "dead"],
    [1150, 194, 1.16, "spruce"],
    [1094, 266, 0.98, "spruce"],
    [1146, 322, 1.06, "dead"],
    // West flank below Mason Lodge
    [58, 520, 1.14, "spruce"],
    [116, 566, 0.96, "dead"],
    [74, 640, 1.18, "spruce"],
    [134, 728, 1.1, "spruce"],
    [78, 778, 1.2, "spruce"],
    // East flank below Shadow Woods
    [1144, 518, 1.12, "spruce"],
    [1086, 566, 0.98, "dead"],
    [1140, 646, 1.16, "spruce"],
    [1080, 732, 1.08, "spruce"],
    [1146, 782, 1.2, "spruce"],
    // South forest framing Omen Shrine
    [250, 772, 1.08, "spruce"],
    [328, 750, 0.96, "dead"],
    [414, 764, 1.14, "spruce"],
    [474, 780, 0.98, "spruce"],
    [728, 778, 1.0, "spruce"],
    [792, 758, 1.14, "spruce"],
    [878, 750, 0.98, "dead"],
    [958, 776, 1.1, "spruce"],
  ];

  treeSpots.forEach(([tx, ty, sc, kind], idx) => {
    const jx = tx + (rand() - 0.5) * 14;
    const jy = ty + (rand() - 0.5) * 10;
    if (kind === "dead") {
      addStaticSprite(deadTextures[idx % deadTextures.length], jx, jy, 132, 160, 0.9, sc, 0.006, idx * 0.9);
    } else {
      addStaticSprite(spruceTextures[idx % spruceTextures.length], jx, jy, 124, 174, 0.9, sc, 0.012, idx * 0.7);
    }
  });

  return { props, lights, chimneys };
};
