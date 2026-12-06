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

// ===== MOONLIT WEATHERED GOTHIC BUILDING HELPERS =====

const drawMoonlitSlateRoof = (
  ctx: CanvasRenderingContext2D,
  leftX: number,
  rightX: number,
  topY: number,
  eaveY: number,
  peakX: number,
  baseColor: string,
  litSlopeColor: string,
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
  // Upper-left cool moonlit roof plane
  ctx.beginPath();
  ctx.moveTo(leftX, eaveY + 6);
  ctx.lineTo(peakX, topY);
  ctx.lineTo(peakX, eaveY + 6);
  ctx.closePath();
  ctx.fillStyle = litSlopeColor;
  ctx.fill();

  // Clean chunky slate slab rows (bold indie-game readability, NOT noisy micro-crosshatch!)
  const rows = 5;
  ctx.strokeStyle = "rgba(10, 12, 18, 0.56)";
  ctx.lineWidth = 1.6;
  for (let r = 1; r < rows; r += 1) {
    const t = r / rows;
    const ry = lerp(topY + 6, eaveY - 2, t);
    const xL = lerp(peakX, leftX, t);
    const xR = lerp(peakX, rightX, t);
    ctx.beginPath();
    ctx.moveTo(xL, ry);
    ctx.lineTo(xR, ry);
    for (let sx = xL + ((r % 2) * 7); sx < xR; sx += 15) {
      ctx.moveTo(sx, ry);
      ctx.lineTo(sx, ry + 10);
    }
    ctx.stroke();
  }

  // Crisp cool silver-blue moonlight ridge & left eave highlight!
  ctx.strokeStyle = "#8eabca";
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(leftX + 3, eaveY - 1);
  ctx.lineTo(peakX, topY + 2);
  ctx.stroke();
  ctx.restore();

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

const drawWindow = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  lit: boolean,
  arched = false,
): void => {
  ctx.save();
  if (lit) {
    const spill = ctx.createRadialGradient(x + w / 2, y + h / 2, 1, x + w / 2, y + h / 2, Math.max(w, h) * 1.15);
    spill.addColorStop(0, "rgba(232, 152, 60, 0.3)");
    spill.addColorStop(1, "rgba(180, 92, 26, 0)");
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
    wg.addColorStop(0, "#f2b85c");
    wg.addColorStop(1, "#9e4d1c");
    ctx.fillStyle = wg;
  } else {
    ctx.fillStyle = "#161a24";
  }
  ctx.fill();

  ctx.strokeStyle = "#17141a";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 1);
  ctx.lineTo(x + w / 2, y + h - 1);
  ctx.moveTo(x + 1, y + h * 0.54);
  ctx.lineTo(x + w - 1, y + h * 0.54);
  ctx.stroke();

  path();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.fillStyle = "#363844";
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
  dg.addColorStop(0, "#463428");
  dg.addColorStop(0.55, "#33251d");
  dg.addColorStop(1, "#211814");
  ctx.fillStyle = dg;
  ctx.fill();

  ctx.strokeStyle = "rgba(10, 10, 14, 0.72)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.35, y + 4);
  ctx.lineTo(x + w * 0.35, y + h);
  ctx.moveTo(x + w * 0.68, y + 4);
  ctx.lineTo(x + w * 0.68, y + h);
  ctx.stroke();

  ctx.fillStyle = "#171720";
  ctx.fillRect(x + 1, y + h * 0.34, w * 0.45, 2.2);
  ctx.fillRect(x + 1, y + h * 0.72, w * 0.45, 2.2);
  ctx.fillStyle = "#c49d56";
  ctx.beginPath();
  ctx.arc(x + w - 4.5, y + h * 0.58, 1.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();
};

// ===== 5 COMPACT PERIMETER VILLAGE BUILDINGS (MOONLIT SLATE + DIM CANDLES) =====

const createTavernTexture = (): Texture =>
  bakeCanvasTexture(216, 192, 2, (ctx) => {
    const cx = 108;
    const baseY = 164;

    ctx.fillStyle = "rgba(8, 10, 16, 0.56)";
    ctx.beginPath();
    ctx.ellipse(cx + 6, baseY + 5, 84, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone chimney
    ctx.fillStyle = "#48515e";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cx + 34, baseY - 140, 20, 50, 2);
    ctx.fill();
    ctx.stroke();

    // Fieldstone foundation
    ctx.fillStyle = "#4a515c";
    ctx.beginPath();
    ctx.roundRect(cx - 70, baseY - 16, 140, 18, 2);
    ctx.fill();
    ctx.stroke();

    // Moonlit aged plaster & dark timber walls
    const wallGrad = ctx.createLinearGradient(cx - 68, baseY - 90, cx + 68, baseY - 14);
    wallGrad.addColorStop(0, "#7c7772");
    wallGrad.addColorStop(0.55, "#605c5b");
    wallGrad.addColorStop(1, "#434248");
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 68, baseY - 90, 136, 76, 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Half-timber oak framing
    ctx.strokeStyle = "#29201c";
    ctx.lineWidth = 4.8;
    ctx.beginPath();
    ctx.moveTo(cx - 68, baseY - 50);
    ctx.lineTo(cx + 68, baseY - 50);
    for (const bx of [-66, -22, 22, 66]) {
      ctx.moveTo(cx + bx, baseY - 90);
      ctx.lineTo(cx + bx, baseY - 14);
    }
    ctx.moveTo(cx - 66, baseY - 50);
    ctx.lineTo(cx - 44, baseY - 88);
    ctx.moveTo(cx + 66, baseY - 50);
    ctx.lineTo(cx + 44, baseY - 88);
    ctx.stroke();

    drawWindow(ctx, cx - 54, baseY - 80, 20, 19, false);
    drawWindow(ctx, cx + 32, baseY - 80, 20, 19, true);
    drawWindow(ctx, cx - 54, baseY - 40, 22, 19, true);
    drawWindow(ctx, cx + 30, baseY - 40, 22, 19, false);

    drawWoodenDoor(ctx, cx - 11, baseY - 43, 22, 43, true);
    drawMoonlitSlateRoof(ctx, cx - 84, cx + 84, baseY - 138, baseY - 84, cx, "#27303d", "#3a4859");
  });

const createChapelTexture = (): Texture =>
  bakeCanvasTexture(196, 214, 2, (ctx) => {
    const cx = 98;
    const baseY = 186;

    ctx.fillStyle = "rgba(8, 10, 16, 0.56)";
    ctx.beginPath();
    ctx.ellipse(cx + 5, baseY + 5, 70, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone bell tower
    ctx.fillStyle = "#5c6675";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cx - 17, baseY - 148, 34, 52, 2);
    ctx.fill();
    ctx.stroke();
    drawWindow(ctx, cx - 7, baseY - 138, 14, 19, false, true);
    // Hanging iron bell inside belfry
    ctx.fillStyle = "#3c3b45";
    ctx.beginPath();
    ctx.arc(cx, baseY - 127, 4.2, Math.PI, 0);
    ctx.lineTo(cx + 5, baseY - 122);
    ctx.lineTo(cx - 5, baseY - 122);
    ctx.closePath();
    ctx.fill();

    drawMoonlitSlateRoof(ctx, cx - 24, cx + 24, baseY - 180, baseY - 146, cx, "#252f3d", "#3a495e");

    // Weathered spire cross
    ctx.strokeStyle = "#8ea6c2";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, baseY - 180);
    ctx.lineTo(cx, baseY - 196);
    ctx.moveTo(cx - 4.5, baseY - 190);
    ctx.lineTo(cx + 4.5, baseY - 190);
    ctx.stroke();

    // Moonlit fieldstone chapel walls
    const wallGrad = ctx.createLinearGradient(cx - 56, baseY - 82, cx + 56, baseY);
    wallGrad.addColorStop(0, "#758091");
    wallGrad.addColorStop(0.55, "#596373");
    wallGrad.addColorStop(1, "#3c4352");
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 54, baseY - 76, 108, 76, 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Subtle stone course blocks
    ctx.fillStyle = "rgba(18, 22, 32, 0.34)";
    for (const [bx, by, bw] of [
      [-46, -66, 18],
      [26, -60, 20],
      [-42, -26, 16],
      [28, -22, 18],
    ]) {
      ctx.fillRect(cx + bx, baseY + by, bw, 7);
    }

    drawMoonlitSlateRoof(ctx, cx - 70, cx + 70, baseY - 120, baseY - 72, cx, "#26303f", "#3a495e");

    // Warm rose gable window
    ctx.fillStyle = "#c9853b";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, baseY - 92, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawWoodenDoor(ctx, cx - 13, baseY - 45, 26, 45, true);
    drawWindow(ctx, cx - 42, baseY - 50, 15, 26, false, true);
    drawWindow(ctx, cx + 27, baseY - 50, 15, 26, true, true);
  });

const createStoneHouseTexture = (): Texture =>
  bakeCanvasTexture(166, 154, 2, (ctx) => {
    const cx = 83;
    const baseY = 132;

    ctx.fillStyle = "rgba(8, 10, 16, 0.54)";
    ctx.beginPath();
    ctx.ellipse(cx + 4, baseY + 4, 60, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    const g = ctx.createLinearGradient(cx - 48, baseY - 68, cx + 48, baseY);
    g.addColorStop(0, "#6f7887");
    g.addColorStop(1, "#444c59");
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(cx - 48, baseY - 66, 96, 66, 2);
    ctx.fill();
    ctx.stroke();

    drawWoodenDoor(ctx, cx - 13, baseY - 42, 26, 42, true);
    drawMoonlitSlateRoof(ctx, cx - 62, cx + 62, baseY - 108, baseY - 62, cx, "#252f3d", "#3a4a5e");
  });

const createCottageTexture = (): Texture =>
  bakeCanvasTexture(184, 168, 2, (ctx) => {
    const cx = 92;
    const baseY = 144;

    ctx.fillStyle = "rgba(8, 10, 16, 0.54)";
    ctx.beginPath();
    ctx.ellipse(cx + 4, baseY + 4, 68, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#4c5461";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(cx - 42, baseY - 122, 16, 44, 2);
    ctx.fill();
    ctx.stroke();

    const wallGrad = ctx.createLinearGradient(cx - 52, baseY - 64, cx + 52, baseY);
    wallGrad.addColorStop(0, "#6c6966");
    wallGrad.addColorStop(1, "#45454a");
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 52, baseY - 62, 104, 62, 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.strokeStyle = "#2b221d";
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(cx - 50, baseY - 62);
    ctx.lineTo(cx - 50, baseY);
    ctx.moveTo(cx + 50, baseY - 62);
    ctx.lineTo(cx + 50, baseY);
    ctx.moveTo(cx - 52, baseY - 34);
    ctx.lineTo(cx + 52, baseY - 34);
    ctx.stroke();

    drawWindow(ctx, cx - 40, baseY - 44, 20, 20, false);
    drawWindow(ctx, cx + 20, baseY - 44, 20, 20, true);
    drawWoodenDoor(ctx, cx - 10, baseY - 40, 20, 40, true);
    drawMoonlitSlateRoof(ctx, cx - 68, cx + 68, baseY - 114, baseY - 58, cx - 3, "#252f3d", "#39485c");
  });

const createSmithyTexture = (): Texture =>
  bakeCanvasTexture(200, 168, 2, (ctx) => {
    const cx = 100;
    const baseY = 144;

    ctx.fillStyle = "rgba(8, 10, 16, 0.54)";
    ctx.beginPath();
    ctx.ellipse(cx + 4, baseY + 4, 76, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Open timber shed + stone forge
    const wallGrad = ctx.createLinearGradient(cx - 58, baseY - 64, cx + 58, baseY);
    wallGrad.addColorStop(0, "#5c4d44");
    wallGrad.addColorStop(1, "#382f2c");
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 58, baseY - 62, 116, 62, 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Glowing low ember forge hearth!
    ctx.fillStyle = "#1c181d";
    ctx.beginPath();
    ctx.moveTo(cx + 2, baseY);
    ctx.lineTo(cx + 2, baseY - 24);
    ctx.arc(cx + 22, baseY - 24, 20, Math.PI, 0);
    ctx.lineTo(cx + 42, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const fg = ctx.createRadialGradient(cx + 22, baseY - 9, 2, cx + 22, baseY - 9, 17);
    fg.addColorStop(0, "#ffd478");
    fg.addColorStop(0.45, "#e87826");
    fg.addColorStop(0.85, "#8f2b14");
    fg.addColorStop(1, "#260f0d");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(cx + 22, baseY - 6, 14, Math.PI, 0);
    ctx.closePath();
    ctx.fill();

    drawWoodenDoor(ctx, cx - 42, baseY - 40, 21, 40, false);
    drawMoonlitSlateRoof(ctx, cx - 74, cx + 74, baseY - 110, baseY - 58, cx, "#2a2b36", "#3d4657");

    // Iron anvil outside
    ctx.fillStyle = "#363d4a";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 12, baseY + 6);
    ctx.lineTo(cx + 2, baseY + 6);
    ctx.lineTo(cx - 1, baseY - 1);
    ctx.lineTo(cx + 7, baseY - 6);
    ctx.lineTo(cx - 14, baseY - 6);
    ctx.lineTo(cx - 9, baseY - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

// ===== WOLF DEN (NORTH — WITH LIVE BLINKING PREDATOR EYES!) & OMEN MONOLITHS (SOUTH) =====

const createWolfDenProp = (): WorldProp => {
  const tex = bakeCanvasTexture(240, 152, 2, (ctx) => {
    const cx = 120;
    const baseY = 128;

    ctx.fillStyle = "rgba(8, 10, 16, 0.62)";
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 4, 96, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    // Craggy dark basalt cliff arch
    const rockGrad = ctx.createLinearGradient(cx - 88, baseY - 104, cx + 88, baseY);
    rockGrad.addColorStop(0, "#505c6e");
    rockGrad.addColorStop(0.5, "#363e4d");
    rockGrad.addColorStop(1, "#202530");
    ctx.fillStyle = rockGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(cx - 94, baseY);
    ctx.lineTo(cx - 80, baseY - 56);
    ctx.lineTo(cx - 50, baseY - 94);
    ctx.lineTo(cx - 14, baseY - 108);
    ctx.lineTo(cx + 26, baseY - 102);
    ctx.lineTo(cx + 62, baseY - 82);
    ctx.lineTo(cx + 88, baseY - 44);
    ctx.lineTo(cx + 94, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp silver-blue moonlit rock facets on upper-left crags
    ctx.fillStyle = "rgba(154, 184, 214, 0.25)";
    ctx.beginPath();
    ctx.moveTo(cx - 78, baseY - 56);
    ctx.lineTo(cx - 50, baseY - 94);
    ctx.lineTo(cx - 14, baseY - 108);
    ctx.lineTo(cx - 26, baseY - 72);
    ctx.lineTo(cx - 54, baseY - 46);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#8aa8c7";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 78, baseY - 56);
    ctx.lineTo(cx - 50, baseY - 94);
    ctx.lineTo(cx - 14, baseY - 108);
    ctx.stroke();

    // Pitch-black gaping cave maw
    ctx.fillStyle = "#06070c";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(cx - 46, baseY);
    ctx.lineTo(cx - 40, baseY - 46);
    ctx.quadraticCurveTo(cx - 24, baseY - 74, cx, baseY - 72);
    ctx.quadraticCurveTo(cx + 28, baseY - 74, cx + 40, baseY - 44);
    ctx.lineTo(cx + 46, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gnarled dead roots hanging creepily down over the cave lip!
    ctx.strokeStyle = "#242228";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 26, baseY - 72);
    ctx.quadraticCurveTo(cx - 22, baseY - 58, cx - 28, baseY - 48);
    ctx.moveTo(cx + 18, baseY - 74);
    ctx.quadraticCurveTo(cx + 24, baseY - 60, cx + 18, baseY - 50);
    ctx.stroke();
  });

  const node = new Container();
  const sprite = new Sprite(tex);
  sprite.anchor.set(0.5, 0.85);
  sprite.width = 240;
  sprite.height = 152;
  node.addChild(sprite);

  // Live menacing crimson predator eyes peering out of the dark cave (subtle slow blink!)
  const eyesGroup = new Container();
  eyesGroup.position.set(0, -40);
  const eyeGlow = new Graphics().ellipse(0, 0, 26, 12).fill({ color: 0xe02828, alpha: 0.24 });
  eyeGlow.blendMode = "add";
  const eyesShape = new Graphics()
    .poly([-18, -3, -6, 1, -13, 3.5])
    .fill({ color: 0xf23838 })
    .poly([18, -3, 6, 1, 13, 3.5])
    .fill({ color: 0xf23838 })
    .circle(-11, 0.5, 1.3)
    .fill({ color: 0xffc28c })
    .circle(11, 0.5, 1.3)
    .fill({ color: 0xffc28c });
  eyesGroup.addChild(eyeGlow, eyesShape);
  node.addChild(eyesGroup);

  const posX = 600;
  const posY = 178;
  node.position.set(posX, posY);

  return {
    node,
    sortY: posY,
    update: (elapsed) => {
      // Menacing slow predatory blink every ~5.5 seconds
      const cycle = elapsed % 5.5;
      let scaleY = 1;
      if (cycle > 5.15 && cycle < 5.38) {
        const b = Math.sin(((cycle - 5.15) / 0.23) * Math.PI);
        scaleY = Math.max(0.08, 1 - b * 0.92);
      }
      eyesShape.scale.y = scaleY;
      eyeGlow.alpha = (0.2 + 0.1 * Math.sin(elapsed * 2.1)) * scaleY;
    },
  };
};

const createOmenMonolithsProp = (): WorldProp => {
  const tex = bakeCanvasTexture(210, 128, 2, (ctx) => {
    const cx = 105;
    const baseY = 106;

    // Eerie violet ground bounce right in front of monoliths
    const vg = ctx.createRadialGradient(cx, baseY - 6, 6, cx, baseY - 6, 72);
    vg.addColorStop(0, "rgba(154, 110, 232, 0.34)");
    vg.addColorStop(1, "rgba(120, 82, 200, 0)");
    ctx.fillStyle = vg;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 2, 74, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    const drawMonolith = (sx: number, sy: number, sw: number, sh: number, tilt: number, runeKind: number) => {
      ctx.save();
      ctx.translate(cx + sx, baseY + sy);
      ctx.rotate(tilt);

      ctx.fillStyle = "rgba(8, 10, 16, 0.58)";
      ctx.beginPath();
      ctx.ellipse(3, 3, sw * 0.6, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      const sg = ctx.createLinearGradient(-sw / 2, -sh, sw / 2, 0);
      sg.addColorStop(0, "#5e6a80");
      sg.addColorStop(0.5, "#3b4254");
      sg.addColorStop(1, "#222633");
      ctx.fillStyle = sg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-sw * 0.48, 0);
      ctx.lineTo(-sw * 0.42, -sh * 0.78);
      ctx.lineTo(-sw * 0.08, -sh);
      ctx.lineTo(sw * 0.32, -sh * 0.84);
      ctx.lineTo(sw * 0.48, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cool silver moonlit upper-left stone edge
      ctx.strokeStyle = "#91adc9";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-sw * 0.42, -sh * 0.76);
      ctx.lineTo(-sw * 0.08, -sh + 1.5);
      ctx.stroke();

      // Carved glowing violet Nordic/occult rune cut INTO the basalt!
      ctx.strokeStyle = "#b794ff";
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      if (runeKind === 0) {
        ctx.moveTo(-3, -sh * 0.68);
        ctx.lineTo(-3, -sh * 0.28);
        ctx.moveTo(-3, -sh * 0.66);
        ctx.lineTo(5, -sh * 0.52);
        ctx.lineTo(-3, -sh * 0.42);
      } else if (runeKind === 1) {
        ctx.moveTo(0, -sh * 0.72);
        ctx.lineTo(0, -sh * 0.24);
        ctx.moveTo(-5, -sh * 0.58);
        ctx.lineTo(5, -sh * 0.48);
        ctx.moveTo(-4, -sh * 0.42);
        ctx.lineTo(4, -sh * 0.32);
      } else if (runeKind === 2) {
        ctx.moveTo(-4, -sh * 0.68);
        ctx.lineTo(4, -sh * 0.54);
        ctx.lineTo(-4, -sh * 0.42);
        ctx.lineTo(4, -sh * 0.28);
      } else {
        ctx.moveTo(0, -sh * 0.66);
        ctx.lineTo(-5, -sh * 0.48);
        ctx.lineTo(0, -sh * 0.32);
        ctx.lineTo(5, -sh * 0.48);
        ctx.closePath();
      }
      ctx.stroke();

      ctx.restore();
    };

    // 4 jagged leaning basalt standing stones (just like Turn 2!)
    drawMonolith(-54, -2, 24, 58, -0.18, 0);
    drawMonolith(-18, -10, 26, 78, -0.06, 1);
    drawMonolith(22, -10, 25, 74, 0.07, 2);
    drawMonolith(56, -2, 23, 56, 0.16, 3);
  });

  const node = new Container();
  const sprite = new Sprite(tex);
  sprite.anchor.set(0.5, 0.84);
  sprite.width = 210;
  sprite.height = 128;
  node.addChild(sprite);

  const runeAura = new Graphics().ellipse(0, -14, 52, 18).fill({ color: 0xa178f0, alpha: 0.22 });
  runeAura.blendMode = "add";
  node.addChild(runeAura);

  const posX = 600;
  const posY = 674;
  node.position.set(posX, posY);

  return {
    node,
    sortY: posY,
    update: (elapsed) => {
      runeAura.alpha = 0.16 + 0.1 * Math.sin(elapsed * 2.2);
    },
  };
};

// ===== SPARSE, COMPLETELY UNIQUE TREES (ZERO COPY-PASTE PINE WALL!) =====

/** #1: Lightning-split pine with pale jagged lightning scar down trunk */
const createLightningSplitPineTexture = (): Texture =>
  bakeCanvasTexture(124, 178, 2, (ctx) => {
    const cx = 62;
    const baseY = 160;
    ctx.fillStyle = "rgba(8, 10, 16, 0.5)";
    ctx.beginPath();
    ctx.ellipse(cx + 4, baseY + 2, 28, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Split dark trunk
    ctx.fillStyle = "#2b2524";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 9, baseY);
    ctx.lineTo(cx - 5, baseY - 68);
    ctx.lineTo(cx + 6, baseY - 68);
    ctx.lineTo(cx + 10, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Jagged dark ragged boughs on both halves
    const tiers = [
      { y: baseY - 38, wL: 38, wR: 32, h: 32 },
      { y: baseY - 66, wL: 30, wR: 26, h: 30 },
      { y: baseY - 94, wL: 22, wR: 18, h: 28 },
      { y: baseY - 120, wL: 14, wR: 11, h: 26 },
    ];
    tiers.forEach((t, i) => {
      ctx.beginPath();
      ctx.moveTo(cx, t.y - t.h);
      ctx.lineTo(cx + t.wR, t.y + 4);
      ctx.lineTo(cx + t.wR * 0.4, t.y - 2);
      ctx.lineTo(cx + t.wR * 0.15, t.y + 7);
      ctx.lineTo(cx - t.wL * 0.35, t.y - 1);
      ctx.lineTo(cx - t.wL, t.y + 4);
      ctx.closePath();
      ctx.fillStyle = i >= 2 ? "#253939" : "#1c2d2e";
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.3;
      ctx.stroke();
    });

    // Stark pale lightning-split fissure running down the upper trunk!
    ctx.strokeStyle = "#d8e4f0";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 2, baseY - 98);
    ctx.lineTo(cx + 3, baseY - 82);
    ctx.lineTo(cx - 4, baseY - 66);
    ctx.lineTo(cx + 2, baseY - 52);
    ctx.stroke();
  });

/** #2: Dramatic gnarled leafless dead oak with hooked claw limbs + perched raven! */
const createGnarledDeadOakProp = (x: number, y: number): WorldProp => {
  const tex = bakeCanvasTexture(156, 174, 2, (ctx) => {
    const cx = 78;
    const baseY = 156;

    ctx.fillStyle = "rgba(8, 10, 16, 0.52)";
    ctx.beginPath();
    ctx.ellipse(cx + 3, baseY + 3, 34, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Heavy knotted roots & twisted trunk
    ctx.fillStyle = "#332f38";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 22, baseY + 4);
    ctx.quadraticCurveTo(cx - 8, baseY - 18, cx - 10, baseY - 62);
    ctx.lineTo(cx + 8, baseY - 62);
    ctx.quadraticCurveTo(cx + 10, baseY - 18, cx + 22, baseY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const drawLimb = (pts: Array<[number, number]>, width: number) => {
      ctx.strokeStyle = INK;
      ctx.lineWidth = width + 2.6;
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(cx + px, baseY + py) : ctx.lineTo(cx + px, baseY + py)));
      ctx.stroke();
      ctx.strokeStyle = "#3c3945";
      ctx.lineWidth = width;
      ctx.stroke();
      // Subtle cool moonlit top edge on limbs
      ctx.strokeStyle = "rgba(146, 178, 208, 0.25)";
      ctx.lineWidth = Math.max(1, width * 0.3);
      ctx.stroke();
    };

    drawLimb([[-6, -58], [-28, -90], [-52, -112], [-64, -126]], 6);
    drawLimb([[-28, -90], [-20, -122], [-28, -142]], 3.6);
    drawLimb([[-42, -104], [-58, -100]], 2.4);
    drawLimb([[4, -60], [20, -96], [46, -120], [60, -136]], 5.5);
    drawLimb([[20, -96], [10, -130], [18, -148]], 3.4);
    drawLimb([[34, -108], [60, -102]], 2.6);
    drawLimb([[6, -50], [34, -68], [52, -78]], 3.6);
  });

  const node = new Container();
  const sprite = new Sprite(tex);
  sprite.anchor.set(0.5, 0.9);
  sprite.width = 156;
  sprite.height = 174;
  node.addChild(sprite);

  // Touch of horror: a perched dark raven watching from the upper branch!
  const raven = new Container();
  raven.position.set(-28, -92);
  const ravenBody = new Graphics()
    .ellipse(0, -4, 6.5, 4.5)
    .fill({ color: 0x0d0f16 })
    .stroke({ width: 1.4, color: 0x5d7691 })
    .circle(4, -9, 3.8)
    .fill({ color: 0x0d0f16 })
    .poly([7, -9.5, 12, -8, 7, -7])
    .fill({ color: 0x4b5361 })
    .poly([-6, -3, -12, 1, -5, 1])
    .fill({ color: 0x0d0f16 })
    .circle(5.2, -9.4, 0.9)
    .fill({ color: 0xd94848 });
  raven.addChild(ravenBody);
  node.addChild(raven);

  node.position.set(x, y);
  return {
    node,
    sortY: y,
    update: (elapsed) => {
      // Occasional eerie head twitch
      const twitch = Math.sin(elapsed * 0.9) > 0.92 ? -1 : 1;
      raven.scale.x = twitch;
      raven.y = -92 + Math.sin(elapsed * 2.2) * 0.6;
    },
  };
};

/** #3: Tall asymmetric crooked pine with moonlit left edge */
const createAsymmetricPineTexture = (seed: number, leanDir: number): Texture =>
  bakeCanvasTexture(118, 172, 2, (ctx) => {
    const rand = createRandom(seed);
    const cx = 59;
    const baseY = 154;
    const lean = leanDir * 11;

    ctx.fillStyle = "rgba(8, 10, 16, 0.48)";
    ctx.beginPath();
    ctx.ellipse(cx + 3, baseY + 2, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#2c2422";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 7, baseY);
    ctx.quadraticCurveTo(cx - 3 + lean * 0.25, baseY - 35, cx - 2 + lean * 0.55, baseY - 82);
    ctx.lineTo(cx + 3 + lean * 0.55, baseY - 82);
    ctx.quadraticCurveTo(cx + 4 + lean * 0.25, baseY - 35, cx + 8, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const tiers = 5;
    for (let t = 0; t < tiers; t += 1) {
      const f = t / (tiers - 1);
      const ty = baseY - 34 - f * 82;
      const tx = cx + lean * f;
      const wL = (34 - f * 22) * (0.88 + rand() * 0.25);
      const wR = (34 - f * 22) * (0.88 + rand() * 0.25);
      const h = 30 - f * 6;

      ctx.beginPath();
      ctx.moveTo(tx, ty - h);
      ctx.lineTo(tx + wR * 0.52, ty - h * 0.36);
      ctx.lineTo(tx + wR, ty + 4);
      ctx.lineTo(tx + wR * 0.44, ty - 1);
      ctx.lineTo(tx + wR * 0.14, ty + 7);
      ctx.lineTo(tx - wL * 0.36, ty - 1);
      ctx.lineTo(tx - wL, ty + 4);
      ctx.lineTo(tx - wL * 0.5, ty - h * 0.38);
      ctx.closePath();

      const grad = ctx.createLinearGradient(tx - wL, ty - h, tx + wR, ty + 5);
      grad.addColorStop(0, t >= 2 ? "#35514e" : "#263d3d");
      grad.addColorStop(0.55, "#1b2e30");
      grad.addColorStop(1, "#111c21");
      ctx.fillStyle = grad;
      ctx.fill();

      // Cool silver moonlight edge along left needles
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = "#7a9cb8";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(tx - wL + 2, ty + 3);
      ctx.lineTo(tx, ty - h + 2);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
  });

/** #4: Splintered twisted dead tree stump with grasping roots */
const createTwistedStumpTexture = (seed: number): Texture =>
  bakeCanvasTexture(96, 86, 2, (ctx) => {
    const flip = seed % 2 === 0 ? 1 : -1;
    const cx = 48;
    const baseY = 70;

    ctx.fillStyle = "rgba(8, 10, 16, 0.5)";
    ctx.beginPath();
    ctx.ellipse(cx + 2, baseY + 3, 30, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#3a3640";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 26 * flip, baseY + 4);
    ctx.quadraticCurveTo(cx - 12 * flip, baseY - 12, cx - 13 * flip, baseY - 46);
    ctx.lineTo(cx - 6 * flip, baseY - 36);
    ctx.lineTo(cx + 2 * flip, baseY - 54);
    ctx.lineTo(cx + 10 * flip, baseY - 38);
    ctx.lineTo(cx + 14 * flip, baseY - 44);
    ctx.quadraticCurveTo(cx + 13 * flip, baseY - 14, cx + 26 * flip, baseY + 4);
    ctx.quadraticCurveTo(cx, baseY + 8, cx - 26 * flip, baseY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Moonlit left bark ridge
    ctx.strokeStyle = "#7991ab";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 12 * flip, baseY - 42);
    ctx.lineTo(cx - 10 * flip, baseY - 8);
    ctx.stroke();
  });

const createBrokenFenceTexture = (): Texture =>
  bakeCanvasTexture(74, 38, 2, (ctx) => {
    ctx.fillStyle = "rgba(8, 10, 16, 0.44)";
    ctx.beginPath();
    ctx.ellipse(37, 32, 30, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#483c36";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(8, 13, 56, 4.5, 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.translate(36, 22);
    ctx.rotate(0.08);
    ctx.beginPath();
    ctx.roundRect(-26, -2, 50, 4.5, 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    for (const [px, tilt] of [
      [12, -0.06],
      [38, 0.04],
      [62, 0.14],
    ]) {
      ctx.save();
      ctx.translate(px, 28);
      ctx.rotate(tilt);
      ctx.fillStyle = "#3c322e";
      ctx.beginPath();
      ctx.roundRect(-3.2, -21, 6.4, 24, 1.5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  });

const createMoonlitBoulderTexture = (): Texture =>
  bakeCanvasTexture(62, 44, 2, (ctx) => {
    ctx.fillStyle = "rgba(8, 10, 16, 0.5)";
    ctx.beginPath();
    ctx.ellipse(31, 35, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    const g = ctx.createLinearGradient(10, 8, 48, 34);
    g.addColorStop(0, "#627285");
    g.addColorStop(0.55, "#424d5c");
    g.addColorStop(1, "#272e38");
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(8, 33);
    ctx.lineTo(14, 14);
    ctx.lineTo(29, 9);
    ctx.lineTo(47, 16);
    ctx.lineTo(54, 31);
    ctx.quadraticCurveTo(31, 37, 8, 33);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cool moonlight rim + dark moss patch
    ctx.strokeStyle = "#8eabca";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(15, 15);
    ctx.lineTo(29, 10.5);
    ctx.stroke();

    ctx.fillStyle = "#2b4238";
    ctx.beginPath();
    ctx.ellipse(27, 16, 9, 3.6, -0.2, 0, Math.PI * 2);
    ctx.fill();
  });

// ===== HERO CENTERPIECES: TAROT TABLE & NATURAL MULTI-TONGUED BONFIRE =====

const createCardTableProp = (): WorldProp => {
  const tex = bakeCanvasTexture(108, 76, 2, (ctx) => {
    const cx = 54;
    const cy = 46;

    ctx.fillStyle = "rgba(8, 8, 14, 0.58)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 16, 42, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#2d1e16";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    for (const lx of [-30, 22]) {
      ctx.beginPath();
      ctx.roundRect(cx + lx, cy - 2, 7.5, 18, 2);
      ctx.fill();
      ctx.stroke();
    }

    const tg = ctx.createLinearGradient(cx, cy - 20, cx, cy + 5);
    tg.addColorStop(0, "#634632");
    tg.addColorStop(1, "#3a271c");
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.roundRect(cx - 38, cy - 20, 76, 24, 5);
    ctx.fill();
    ctx.stroke();

    // 3 Fanned antique tarot cards on table
    const cards = [
      { x: -17, y: -9, rot: -0.1 },
      { x: 0, y: -10, rot: 0 },
      { x: 17, y: -9, rot: 0.1 },
    ];
    cards.forEach((c) => {
      ctx.save();
      ctx.translate(cx + c.x, cy + c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = "#d9ccb4";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-6.8, -8.8, 13.6, 17.6, 1.8);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#5c4230";
      ctx.lineWidth = 1.1;
      ctx.strokeRect(-4.2, -6.2, 8.4, 12.4);
      ctx.restore();
    });

    // Single melted wax candle on right edge
    ctx.fillStyle = "#ebe0c8";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(cx + 27, cy - 24, 5.5, 12, 1.4);
    ctx.fill();
    ctx.stroke();
  });

  const node = new Container();
  const sprite = new Sprite(tex);
  sprite.anchor.set(0.5, 0.82);
  sprite.width = 108;
  sprite.height = 76;
  node.addChild(sprite);

  const candleFlame = new Graphics()
    .circle(0, 0, 8)
    .fill({ color: 0xf2a23c, alpha: 0.32 })
    .ellipse(0, -1, 2.2, 4.2)
    .fill({ color: 0xffe89c });
  candleFlame.blendMode = "add";
  candleFlame.position.set(30, -40);
  node.addChild(candleFlame);

  const posX = CX;
  const posY = CY - 94;
  node.position.set(posX, posY);

  return {
    node,
    sortY: posY,
    update: (elapsed) => {
      const f = 0.86 + 0.14 * Math.sin(elapsed * 13.5);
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

    ctx.fillStyle = "rgba(8, 8, 14, 0.64)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 5, 54, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    const coalGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 34);
    coalGrad.addColorStop(0, "#ffb84d");
    coalGrad.addColorStop(0.48, "#d94b1a");
    coalGrad.addColorStop(0.82, "#541a10");
    coalGrad.addColorStop(1, "#1c1212");
    ctx.fillStyle = coalGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 35, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // 12 Rough stone ring boulders with warm firelight inside & cool moonlit rim outside
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const sx = cx + Math.cos(a) * 39;
      const sy = cy + Math.sin(a) * 17;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = i % 2 === 0 ? "#5a5c66" : "#494b54";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255, 160, 62, 0.48)";
      ctx.beginPath();
      ctx.ellipse(-Math.cos(a) * 3.5, -Math.sin(a) * 2.2 - 1, 5.5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const [ox, oy, rot, len, col] of [
      [-4, 2, 0.42, 48, "#2e1e15"],
      [4, 1, -0.38, 48, "#3d281c"],
      [0, -2, 0.12, 44, "#261811"],
      [-8, -4, -0.62, 34, "#362217"],
      [8, -4, 0.58, 34, "#2c1b12"],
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
      ctx.strokeStyle = "#ff6e20";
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

  const glowTex = bakeCanvasTexture(280, 190, 1, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255, 182, 78, 0.56)");
    g.addColorStop(0.36, "rgba(236, 112, 34, 0.28)");
    g.addColorStop(0.72, "rgba(182, 54, 18, 0.08)");
    g.addColorStop(1, "rgba(182, 54, 18, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const warmGlow = new Sprite(glowTex);
  warmGlow.anchor.set(0.5);
  warmGlow.blendMode = "add";
  warmGlow.position.set(0, -6);
  node.addChild(warmGlow);

  // Soft angled dark smoke drifting off the bonfire
  const rand = createRandom(4242);
  const fireSmoke = Array.from({ length: 6 }, (_, i) => {
    const g = new Graphics().circle(0, 0, 11).fill({ color: 0x161a24, alpha: 0.24 });
    node.addChild(g);
    return { g, phase: i / 6, speed: 0.22 + rand() * 0.08 };
  });

  const drawOrganicFlame = (w: number, h: number, color: number, curveBias: number, alpha = 1): Graphics => {
    const g = new Graphics();
    g.moveTo(-w, 0)
      .bezierCurveTo(-w * 1.15, -h * 0.34, -w * 0.25 + curveBias * 0.5, -h * 0.66, curveBias, -h)
      .bezierCurveTo(w * 0.45 + curveBias * 0.4, -h * 0.62, w * 1.12, -h * 0.32, w, 0)
      .quadraticCurveTo(0, w * 0.38, -w, 0)
      .fill({ color, alpha });
    return g;
  };

  const tongueConfigs = [
    { x: -16, y: -1, w: 12, h: 42, c: 0xc22e19, bias: -8, speed: 7.4, phase: 0.2, sway: 0.16, stretch: 0.18 },
    { x: 16, y: -1, w: 12, h: 40, c: 0xc22e19, bias: 9, speed: 8.1, phase: 1.5, sway: 0.16, stretch: 0.2 },
    { x: 0, y: -2, w: 22, h: 62, c: 0xd43b1a, bias: -3, speed: 6.4, phase: 0.8, sway: 0.11, stretch: 0.15 },
    { x: -12, y: 0, w: 10, h: 46, c: 0xeb5e1a, bias: -6, speed: 9.2, phase: 2.1, sway: 0.15, stretch: 0.22 },
    { x: 11, y: 0, w: 11, h: 49, c: 0xf0681e, bias: 7, speed: 8.6, phase: 3.4, sway: 0.15, stretch: 0.22 },
    { x: -2, y: -1, w: 16, h: 58, c: 0xf77b20, bias: 4, speed: 7.8, phase: 0.4, sway: 0.12, stretch: 0.17 },
    { x: -7, y: 1, w: 8, h: 38, c: 0xffa62e, bias: -4, speed: 10.6, phase: 1.9, sway: 0.17, stretch: 0.24 },
    { x: 7, y: 1, w: 8, h: 41, c: 0xffaf33, bias: 5, speed: 11.2, phase: 4.1, sway: 0.17, stretch: 0.24 },
    { x: 0, y: 1, w: 12, h: 48, c: 0xffc240, bias: -2, speed: 9.5, phase: 2.7, sway: 0.12, stretch: 0.18 },
    { x: -3, y: 2, w: 6, h: 26, c: 0xffe680, bias: -1, speed: 12.2, phase: 0.9, sway: 0.1, stretch: 0.16 },
    { x: 2, y: 2, w: 7, h: 30, c: 0xfff4bd, bias: 2, speed: 13.0, phase: 3.0, sway: 0.1, stretch: 0.18 },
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

  const flameWisps = Array.from({ length: 6 }, () => {
    const g = drawOrganicFlame(4.2, 13, 0xff9b30, (rand() - 0.5) * 4, 0.85);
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

  const embers = Array.from({ length: 28 }, () => {
    const g = new Graphics()
      .circle(0, 0, 1.3 + rand() * 1.5)
      .fill({ color: rand() > 0.35 ? 0xffcc5c : 0xff7026 });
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
      warmGlow.alpha = (0.82 + flicker * 0.36) * lerp(1, 0.55, dayT) * lerp(1, 0.62, nightT);
      warmGlow.scale.set(1 + 0.05 * Math.sin(elapsed * 5.8));

      fireSmoke.forEach((s) => {
        const t = (elapsed * s.speed + s.phase) % 1;
        s.g.position.set(t * 36 + Math.sin(t * 6 + s.phase * 8) * 6, -42 - t * 88);
        s.g.scale.set(0.75 + t * 1.65);
        s.g.alpha = Math.sin(t * Math.PI) * 0.32;
      });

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

// ===== MAIN DECOMPRESSED WORLD BUILDER =====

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

  // --- 1. Hero Centerpieces ---
  props.push(createCardTableProp());
  props.push(createCampfireProp());
  lights.push(
    { x: CX, y: CY + 6, radius: 325, color: "#ffa242", intensity: 0.96, flicker: 0.16, phase: 0, kind: "fire" },
    { x: CX + 30, y: CY - 134, radius: 52, color: "#f0b458", intensity: 0.36, flicker: 0.12, phase: 1.8, kind: "lamp" },
  );

  // --- 2. 5 Compact Perimeter Buildings (scaled down ~25-30% & pushed to corners/edges!) ---
  const tavernTex = createTavernTexture();
  addStaticSprite(tavernTex, 198, 200, 216, 192, 0.86, 0.78);
  lights.push({ x: 192, y: 170, radius: 112, color: "#e69640", intensity: 0.42, flicker: 0.08, phase: 0.7, kind: "window" });
  chimneys.push({ x: 230, y: 84 });

  const chapelTex = createChapelTexture();
  addStaticSprite(chapelTex, 1044, 248, 196, 214, 0.87, 0.80);
  lights.push({ x: 1054, y: 215, radius: 102, color: "#de8f3a", intensity: 0.38, flicker: 0.06, phase: 1.4, kind: "window" });

  const stoneHouseTex = createStoneHouseTexture();
  addStaticSprite(stoneHouseTex, 56, 422, 166, 154, 0.86, 0.78);

  const cottageTex = createCottageTexture();
  addStaticSprite(cottageTex, 196, 708, 184, 168, 0.86, 0.78);
  lights.push({ x: 218, y: 678, radius: 96, color: "#de8f3a", intensity: 0.38, flicker: 0.07, phase: 3.1, kind: "window" });
  chimneys.push({ x: 168, y: 608 });

  const smithyTex = createSmithyTexture();
  addStaticSprite(smithyTex, 1044, 686, 200, 168, 0.86, 0.80);
  lights.push({ x: 1062, y: 668, radius: 132, color: "#eb7028", intensity: 0.56, flicker: 0.16, phase: 4.0, kind: "forge" });

  // --- 3. Landmarks: Wolf Den (North, framed cleanly below top HUD) & Omen Monoliths (South) ---
  props.push(createWolfDenProp());
  lights.push({ x: 600, y: 140, radius: 86, color: "#e03232", intensity: 0.4, flicker: 0.14, phase: 2.1, kind: "shrine" });

  props.push(createOmenMonolithsProp());
  lights.push({ x: 600, y: 660, radius: 136, color: "#9b76e8", intensity: 0.56, flicker: 0.1, phase: 1.1, kind: "shrine" });

  // --- 4. SPARSE, COMPLETELY UNIQUE TREES (ONLY 7 TOTAL — ZERO COPY-PASTE WALL!) ---
  // 1) Lightning-split pine (far top-left)
  addStaticSprite(createLightningSplitPineTexture(), 60, 192, 124, 178, 0.9, 0.96, 0.008, 0.4);
  // 2) Dramatic gnarled leafless dead oak + perched watching raven (north-east)
  props.push(createGnarledDeadOakProp(848, 194));
  // 3) Tall crooked leaning pine (far right mid)
  addStaticSprite(createAsymmetricPineTexture(311, -1), 1142, 422, 118, 172, 0.9, 0.96, 0.012, 1.3);
  // 4 & 5) Two distinct splintered dead stumps with grasping roots
  addStaticSprite(createTwistedStumpTexture(2), 1074, 496, 96, 86, 0.84, 0.92);
  addStaticSprite(createTwistedStumpTexture(3), 854, 774, 96, 86, 0.84, 0.88);
  // 6 & 7) Just two scraggly asymmetric dark pines at varied scales behind corners
  addStaticSprite(createAsymmetricPineTexture(521, 1), 356, 136, 118, 172, 0.9, 0.86, 0.01, 2.5);
  addStaticSprite(createAsymmetricPineTexture(733, -1), 960, 128, 118, 172, 0.9, 0.78, 0.01, 3.8);

  // --- 5. Broken Wooden Fence Fragments & Moonlit Mossy Boulders ---
  const fenceTex = createBrokenFenceTexture();
  for (const [fx, fy, sc] of [
    [136, 368, 0.78],
    [886, 258, 0.76],
    [328, 720, 0.82],
  ] as const) {
    addStaticSprite(fenceTex, fx, fy, 74, 38, 0.84, sc);
  }

  const boulderTex = createMoonlitBoulderTexture();
  for (const [bx, by, sc] of [
    [438, 172, 0.85],
    [742, 166, 0.92],
    [82, 548, 0.95],
    [945, 392, 0.78],
  ] as const) {
    addStaticSprite(boulderTex, bx, by, 62, 44, 0.8, sc);
  }

  return { props, lights, chimneys };
};
