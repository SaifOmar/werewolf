import { Container, Graphics, Sprite, type Texture } from "pixi.js";
import { VILLAGE_WORLD } from "@werewolf/shared";
import { bakeCanvasTexture, createRandom, INK, lerp } from "./prng";
import {
  createBlacksmithLeanToTexture,
  createLeaningChapelTexture,
  createMasonHovelTexture,
  createSlumpedHutTexture,
  createSwaybackTavernTexture,
} from "./buildings";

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

export interface WorldObstacle {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

export interface WorldPropsResult {
  props: WorldProp[];
  lights: WorldLightSource[];
  chimneys: Array<{ x: number; y: number }>;
  obstacles: WorldObstacle[];
}

const CX = VILLAGE_WORLD.CENTER_X;
const CY = VILLAGE_WORLD.CENTER_Y;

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

interface FlamePlume {
  sprite: Sprite;
  phase: number;
  speed: number;
  baseX: number;
  baseY: number;
  height: number;
  scaleX: number;
  scaleY: number;
  swayFreq: number;
  swayAmp: number;
  swayPhase: number;
}

const mixRgb = (c1: number, c2: number, t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  const r = Math.round(((c1 >> 16) & 255) + (((c2 >> 16) & 255) - ((c1 >> 16) & 255)) * k);
  const g = Math.round(((c1 >> 8) & 255) + (((c2 >> 8) & 255) - ((c1 >> 8) & 255)) * k);
  const b = Math.round((c1 & 255) + ((c2 & 255) - (c1 & 255)) * k);
  return (r << 16) | (g << 8) | b;
};

const sampleFireTint = (t: number): number => {
  if (t < 0.22) return mixRgb(0xfff5cc, 0xffcc4d, t / 0.22);
  if (t < 0.56) return mixRgb(0xffcc4d, 0xf05c18, (t - 0.22) / 0.34);
  return mixRgb(0xf05c18, 0x8f1910, (t - 0.56) / 0.44);
};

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

  const rand = createRandom(4242);

  const smokeTex = bakeCanvasTexture(64, 64, 1, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(26, 30, 42, 0.34)");
    g.addColorStop(0.55, "rgba(22, 26, 36, 0.14)");
    g.addColorStop(1, "rgba(22, 26, 36, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });

  const fireSmoke = Array.from({ length: 8 }, (_, i) => {
    const sprite = new Sprite(smokeTex);
    sprite.anchor.set(0.5);
    node.addChild(sprite);
    return {
      sprite,
      phase: i / 8 + rand() * 0.08,
      speed: 0.18 + rand() * 0.07,
      ox: (rand() - 0.5) * 14,
      drift: 22 + rand() * 18,
    };
  });

  const flamePuffTex = bakeCanvasTexture(64, 84, 1, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h * 0.58;
    const g = ctx.createRadialGradient(cx, cy, 3, cx, cy - 6, w * 0.48);
    g.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    g.addColorStop(0.32, "rgba(255, 255, 255, 0.72)");
    g.addColorStop(0.68, "rgba(255, 255, 255, 0.22)");
    g.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 4, w * 0.44, h * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  const coalPulse = new Graphics()
    .ellipse(0, 2, 26, 11)
    .fill({ color: 0xff6b22, alpha: 0.38 })
    .ellipse(0, 1, 16, 7)
    .fill({ color: 0xffbb44, alpha: 0.42 });
  coalPulse.blendMode = "add";
  node.addChild(coalPulse);

  const plumes: FlamePlume[] = Array.from({ length: 28 }, (_, i) => {
    const sprite = new Sprite(flamePuffTex);
    sprite.anchor.set(0.5, 0.72);
    sprite.blendMode = "add";
    node.addChild(sprite);
    const centerBias = (rand() - 0.5) * (rand() < 0.65 ? 18 : 30);
    return {
      sprite,
      phase: (i / 28 + rand() * 0.06) % 1,
      speed: 0.72 + rand() * 0.56,
      baseX: centerBias,
      baseY: 2 + (rand() - 0.5) * 6,
      height: 44 + rand() * 30 - Math.abs(centerBias) * 0.65,
      scaleX: 0.36 + rand() * 0.28,
      scaleY: 0.42 + rand() * 0.32,
      swayFreq: 5.2 + rand() * 4.5,
      swayAmp: 3.5 + rand() * 6.5,
      swayPhase: rand() * Math.PI * 2,
    };
  });

  const coreFlames = new Graphics();
  coreFlames.blendMode = "add";
  node.addChild(coreFlames);

  const drawLickingTongue = (
    g: Graphics,
    ox: number,
    oy: number,
    baseW: number,
    h: number,
    elapsed: number,
    phase: number,
    color: number,
    alpha: number,
  ) => {
    const steps = 8;
    const leftPts: Array<[number, number]> = [];
    const rightPts: Array<[number, number]> = [];
    let tipX = ox;
    let tipY = oy - h;
    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      const y = oy - u * h;
      const wave =
        Math.sin(u * 5.2 - elapsed * 8.4 + phase) * (5.2 * u) +
        Math.sin(u * 9.5 - elapsed * 13.2 + phase * 1.7) * (2.4 * u);
      const halfW = baseW * Math.pow(1 - u, 0.78) * (1 + 0.14 * Math.sin(u * 6 - elapsed * 7 + phase));
      const cx = ox + wave;
      if (i === steps) {
        tipX = cx;
        tipY = y;
      } else {
        leftPts.push([cx - halfW, y]);
        rightPts.push([cx + halfW, y]);
      }
    }
    g.moveTo(leftPts[0][0], leftPts[0][1]);
    for (let i = 1; i < leftPts.length; i += 1) {
      g.lineTo(leftPts[i][0], leftPts[i][1]);
    }
    g.lineTo(tipX, tipY);
    for (let i = rightPts.length - 1; i >= 0; i -= 1) {
      g.lineTo(rightPts[i][0], rightPts[i][1]);
    }
    g.quadraticCurveTo(ox, oy + baseW * 0.35, leftPts[0][0], leftPts[0][1]);
    g.fill({ color, alpha });
  };

  const embers = Array.from({ length: 24 }, () => {
    const g = new Graphics()
      .circle(0, 0, 1.1 + rand() * 1.2)
      .fill({ color: rand() > 0.3 ? 0xffd26a : 0xff7b28 });
    g.blendMode = "add";
    node.addChild(g);
    return {
      g,
      phase: rand(),
      speed: 0.24 + rand() * 0.3,
      ox: (rand() - 0.5) * 20,
      drift: (rand() - 0.5) * 58,
      amp: 6 + rand() * 11,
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
        0.24 * Math.sin(elapsed * 8.6) +
        0.16 * Math.sin(elapsed * 14.3 + 1.2) +
        0.1 * Math.sin(elapsed * 22.9);

      const scaleMod = lerp(1, 0.84, nightT);
      const windLean = Math.sin(elapsed * 1.7) * 4.5 + Math.sin(elapsed * 3.9) * 2.2;

      warmGlow.alpha = (0.76 + flicker * 0.34) * lerp(1, 0.55, dayT) * lerp(1, 0.65, nightT);
      warmGlow.scale.set(1 + 0.045 * Math.sin(elapsed * 5.4));
      coalPulse.alpha = 0.68 + flicker * 0.32;

      fireSmoke.forEach((s) => {
        const t = (elapsed * s.speed + s.phase) % 1;
        s.sprite.position.set(
          s.ox + t * s.drift + windLean * t * 2.2 + Math.sin(t * 5.2 + s.phase * 9) * 5,
          -34 - t * 94,
        );
        s.sprite.scale.set(0.55 + t * 1.45);
        s.sprite.alpha = Math.sin(t * Math.PI) * lerp(0.52, 0.34, nightT);
      });

      plumes.forEach((p) => {
        const t = (elapsed * p.speed + p.phase) % 1;
        const rise = Math.pow(t, 0.88) * p.height * scaleMod;
        const curl = Math.sin(elapsed * p.swayFreq + p.swayPhase + t * 4.2) * p.swayAmp * t;
        const pullCenter = p.baseX * (1 - t * 0.52);
        p.sprite.position.set(pullCenter + curl + windLean * t * 1.4, p.baseY - rise);
        const sx = p.scaleX * (1 - t * 0.72) * (1 + 0.12 * Math.sin(elapsed * 9 + p.swayPhase)) * scaleMod;
        const sy = p.scaleY * (0.78 + t * 0.55) * (1 - t * 0.58) * scaleMod;
        p.sprite.scale.set(Math.max(0.04, sx), Math.max(0.04, sy));
        p.sprite.rotation = (curl + windLean * t) * 0.028;
        p.sprite.tint = sampleFireTint(t);
        const fadeIn = Math.min(1, t / 0.14);
        const fadeOut = Math.pow(1 - t, 1.35);
        p.sprite.alpha = fadeIn * fadeOut * lerp(0.62, 0.48, nightT);
      });

      coreFlames.clear();
      drawLickingTongue(coreFlames, -6, 1, 9 * scaleMod, (34 + flicker * 8) * scaleMod, elapsed, 0.4, 0xf0651c, 0.36);
      drawLickingTongue(coreFlames, 7, 1, 8.5 * scaleMod, (32 + flicker * 7) * scaleMod, elapsed, 2.3, 0xf27420, 0.34);
      drawLickingTongue(coreFlames, 0, 2, 11 * scaleMod, (44 + flicker * 11) * scaleMod, elapsed, 1.1, 0xffa62e, 0.44);
      drawLickingTongue(coreFlames, 0, 3, 6.2 * scaleMod, (24 + flicker * 6) * scaleMod, elapsed, 3.6, 0xfff0b2, 0.52);

      embers.forEach((e) => {
        const t = (elapsed * e.speed + e.phase) % 1;
        e.g.position.set(
          e.ox + windLean * t * 2 + Math.sin(t * 7.5 + e.phase * 12) * e.amp + e.drift * t,
          -14 - t * 142,
        );
        e.g.alpha = Math.sin(t * Math.PI) * lerp(0.92, 0.58, nightT);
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
  const obstacles: WorldObstacle[] = [];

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

  props.push(createCardTableProp());
  obstacles.push({ x: CX, y: CY - 106, rx: 56, ry: 22 });
  props.push(createCampfireProp());
  lights.push(
    { x: CX, y: CY + 6, radius: 325, color: "#ffa242", intensity: 0.96, flicker: 0.16, phase: 0, kind: "fire" },
    { x: CX + 30, y: CY - 134, radius: 52, color: "#f0b458", intensity: 0.36, flicker: 0.12, phase: 1.8, kind: "lamp" },
  );

  const tavernTex = createSwaybackTavernTexture();
  addStaticSprite(tavernTex, 212, 232, 280, 250, 0.87, 0.94);
  obstacles.push({ x: 210, y: 205, rx: 112, ry: 58 });
  lights.push({ x: 205, y: 194, radius: 132, color: "#e69640", intensity: 0.44, flicker: 0.08, phase: 0.7, kind: "window" });
  chimneys.push({ x: 146, y: 36 });

  const chapelTex = createLeaningChapelTexture();
  addStaticSprite(chapelTex, 1054, 284, 260, 298, 0.89, 0.96);
  obstacles.push({ x: 1046, y: 254, rx: 106, ry: 58 });
  lights.push({ x: 1018, y: 194, radius: 112, color: "#de8f3a", intensity: 0.4, flicker: 0.06, phase: 1.4, kind: "window" });

  const hutTex = createSlumpedHutTexture();
  addStaticSprite(hutTex, 68, 464, 228, 206, 0.88, 0.92);
  obstacles.push({ x: 76, y: 442, rx: 92, ry: 48 });
  chimneys.push({ x: 64, y: 312 });

  const hovelTex = createMasonHovelTexture();
  addStaticSprite(hovelTex, 232, 728, 262, 206, 0.88, 0.92);
  obstacles.push({ x: 230, y: 702, rx: 104, ry: 54 });
  lights.push({ x: 184, y: 690, radius: 98, color: "#de8f3a", intensity: 0.36, flicker: 0.07, phase: 3.1, kind: "window" });
  chimneys.push({ x: 176, y: 604 });

  const smithyTex = createBlacksmithLeanToTexture();
  addStaticSprite(smithyTex, 1044, 706, 266, 224, 0.87, 0.92);
  obstacles.push({ x: 1038, y: 678, rx: 106, ry: 54 });
  lights.push({ x: 1074, y: 682, radius: 150, color: "#f07428", intensity: 0.62, flicker: 0.16, phase: 4.0, kind: "forge" });
  chimneys.push({ x: 1094, y: 542 });

  props.push(createWolfDenProp());
  obstacles.push({ x: 600, y: 150, rx: 94, ry: 32 });
  lights.push({ x: 600, y: 140, radius: 86, color: "#e03232", intensity: 0.4, flicker: 0.14, phase: 2.1, kind: "shrine" });

  props.push(createOmenMonolithsProp());
  obstacles.push({ x: 600, y: 658, rx: 88, ry: 34 });
  lights.push({ x: 600, y: 660, radius: 136, color: "#9b76e8", intensity: 0.56, flicker: 0.1, phase: 1.1, kind: "shrine" });

  addStaticSprite(createLightningSplitPineTexture(), 60, 192, 124, 178, 0.9, 0.96, 0.008, 0.4);
  obstacles.push({ x: 60, y: 184, rx: 32, ry: 20 });
  props.push(createGnarledDeadOakProp(848, 194));
  obstacles.push({ x: 848, y: 184, rx: 40, ry: 24 });
  addStaticSprite(createAsymmetricPineTexture(311, -1), 1142, 422, 118, 172, 0.9, 0.96, 0.012, 1.3);
  obstacles.push({ x: 1142, y: 414, rx: 32, ry: 20 });
  addStaticSprite(createTwistedStumpTexture(2), 1074, 496, 96, 86, 0.84, 0.92);
  obstacles.push({ x: 1074, y: 488, rx: 34, ry: 22 });
  addStaticSprite(createTwistedStumpTexture(3), 854, 774, 96, 86, 0.84, 0.88);
  obstacles.push({ x: 854, y: 766, rx: 34, ry: 22 });
  addStaticSprite(createAsymmetricPineTexture(521, 1), 356, 136, 118, 172, 0.9, 0.86, 0.01, 2.5);
  obstacles.push({ x: 356, y: 128, rx: 30, ry: 18 });
  addStaticSprite(createAsymmetricPineTexture(733, -1), 960, 128, 118, 172, 0.9, 0.78, 0.01, 3.8);
  obstacles.push({ x: 960, y: 120, rx: 28, ry: 18 });

  const fenceTex = createBrokenFenceTexture();
  for (const [fx, fy, sc] of [
    [136, 368, 0.78],
    [886, 258, 0.76],
    [328, 720, 0.82],
  ] as const) {
    addStaticSprite(fenceTex, fx, fy, 74, 38, 0.84, sc);
    obstacles.push({ x: fx, y: fy - 4, rx: 36, ry: 16 });
  }

  const boulderTex = createMoonlitBoulderTexture();
  for (const [bx, by, sc] of [
    [438, 172, 0.85],
    [742, 166, 0.92],
    [82, 548, 0.95],
    [945, 392, 0.78],
  ] as const) {
    addStaticSprite(boulderTex, bx, by, 62, 44, 0.8, sc);
    obstacles.push({ x: bx, y: by - 4, rx: 30, ry: 18 });
  }

  return { props, lights, chimneys, obstacles };
};
