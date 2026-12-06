import { Container, Graphics, Sprite, Text, type Texture } from "pixi.js";
import type { VillageEmote, VillageFacing } from "@werewolf/shared";
import type { VillageAvatarHandle, VillageAvatarStatus } from "../types";
import {
  bakeCanvasTexture,
  clamp01,
  hashString,
  hexToCss,
  INK,
  INK_HEX,
  shadeHex,
} from "./prng";

interface CloakPalette {
  main: number;
  accent: number;
  trim: number;
}

// Cohesive, moody, desaturated dark-medieval cloak palettes (zero toy/neon colors!)
const PALETTES: readonly CloakPalette[] = [
  { main: 0x5e242a, accent: 0xb58e4c, trim: 0x854249 }, // Dried Blood
  { main: 0x293d34, accent: 0xa88a50, trim: 0x456355 }, // Charred Pine
  { main: 0x333f52, accent: 0x9aa7ba, trim: 0x52637d }, // Storm Slate
  { main: 0x453047, accent: 0xb08f56, trim: 0x694d6b }, // Ash Plum
  { main: 0x664d2e, accent: 0xc4a46a, trim: 0x8f7149 }, // Weathered Ochre
  { main: 0x284044, accent: 0xa8925a, trim: 0x436368 }, // Iron Teal
  { main: 0x4f2634, accent: 0xb59158, trim: 0x754253 }, // Smoked Wine
  { main: 0x3a3e4d, accent: 0xaa925e, trim: 0x5a6073 }, // Ash Cobalt
  { main: 0x5c3629, accent: 0xb8965c, trim: 0x825544 }, // Dried Rust
  { main: 0x3d4633, accent: 0xb0965c, trim: 0x5d694f }, // Dead Olive
  { main: 0x2e3147, accent: 0x9fa3bf, trim: 0x4c5170 }, // Midnight Indigo
  { main: 0x4d3c2f, accent: 0xb59660, trim: 0x705a49 }, // Dark Umber
];

type HatKind = "deephood" | "witchbrim" | "inquisitor" | "wolfpelt" | "highcollar" | "tattered" | "maskcowl" | "shroud";
const HAT_KINDS: readonly HatKind[] = [
  "deephood",
  "witchbrim",
  "inquisitor",
  "wolfpelt",
  "highcollar",
  "tattered",
  "maskcowl",
  "shroud",
];

const UI_FONT = "Lexend, -apple-system, BlinkMacSystemFont, sans-serif";
const DISPLAY_FONT = "Alyamama, Cinzel, Georgia, serif";
const ANTIQUE_GOLD = 0xc49c54;
const HAUNTED_SAGE = 0x4f946d;
const DRIED_CRIMSON = 0xa83842;
const BONE_TEXT = 0xe6dac4;

const cloakTextureCache = new Map<string, Texture>();
const headTextureCache = new Map<string, Texture>();

/** Guarded, hunched gothic cloak torso with crossed/clutched arms & tattered hem */
const getCloakTexture = (palette: CloakPalette, variant: HatKind): Texture => {
  const key = `${palette.main}-${variant}`;
  const cached = cloakTextureCache.get(key);
  if (cached) return cached;

  const tex = bakeCanvasTexture(60, 62, 2, (ctx) => {
    const cx = 30;
    const bottomY = 54;
    const base = hexToCss(palette.main);
    const dark = hexToCss(shadeHex(palette.main, 0.56));
    const deep = hexToCss(shadeHex(palette.main, 0.36));
    const light = hexToCss(shadeHex(palette.main, 1.24));
    const trim = hexToCss(palette.trim);
    const accent = hexToCss(palette.accent);

    // Taller, hunched, guarded cloak silhouette leaning subtly forward (+x)
    const bodyPath = () => {
      ctx.beginPath();
      ctx.moveTo(cx - 16, bottomY);
      ctx.bezierCurveTo(cx - 19, bottomY - 18, cx - 17, bottomY - 34, cx - 10, bottomY - 40);
      ctx.lineTo(cx + 11, bottomY - 39);
      ctx.bezierCurveTo(cx + 17, bottomY - 33, cx + 19, bottomY - 16, cx + 16, bottomY);
      // Slight tattered gothic hem notches
      ctx.lineTo(cx + 9, bottomY + 3);
      ctx.lineTo(cx + 4, bottomY - 1);
      ctx.lineTo(cx - 2, bottomY + 3.5);
      ctx.lineTo(cx - 9, bottomY);
      ctx.lineTo(cx - 16, bottomY);
      ctx.closePath();
    };

    bodyPath();
    const grad = ctx.createLinearGradient(cx - 17, bottomY - 40, cx + 17, bottomY + 2);
    grad.addColorStop(0, light);
    grad.addColorStop(0.45, base);
    grad.addColorStop(1, dark);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    bodyPath();
    ctx.clip();

    // Heavy vertical cloak shadows
    ctx.fillStyle = "rgba(8, 6, 12, 0.38)";
    ctx.beginPath();
    ctx.moveTo(cx - 6, bottomY - 40);
    ctx.quadraticCurveTo(cx - 14, bottomY - 18, cx - 18, bottomY + 6);
    ctx.lineTo(cx - 4, bottomY + 6);
    ctx.quadraticCurveTo(cx - 6, bottomY - 18, cx - 1, bottomY - 40);
    ctx.closePath();
    ctx.fill();

    // Subtle weathered hem border
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 17, bottomY - 4);
    ctx.quadraticCurveTo(cx, bottomY + 1, cx + 17, bottomY - 4);
    ctx.stroke();

    // Hunched raised shoulder mantle / capelet drawn tightly around torso
    ctx.fillStyle = hexToCss(shadeHex(palette.main, 0.82));
    ctx.beginPath();
    ctx.moveTo(cx - 17, bottomY - 22);
    ctx.quadraticCurveTo(cx - 2, bottomY - 14, cx + 16, bottomY - 23);
    ctx.lineTo(cx + 13, bottomY - 40);
    ctx.lineTo(cx - 12, bottomY - 41);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Suspicious folded/clutched sleeve across chest (guarded posture!)
    ctx.fillStyle = dark;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(cx - 13, bottomY - 28);
    ctx.quadraticCurveTo(cx - 2, bottomY - 22, cx + 9, bottomY - 26);
    ctx.quadraticCurveTo(cx + 10, bottomY - 18, cx - 2, bottomY - 16);
    ctx.quadraticCurveTo(cx - 13, bottomY - 18, cx - 15, bottomY - 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gloved hand gripping the opposite cloak fold tightly
    ctx.fillStyle = "#1b161c";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(cx + 7, bottomY - 22, 3.6, 2.8, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // High wrapped cowl / collar pulled up over chin (suspicious!)
    ctx.fillStyle = variant === "maskcowl" ? deep : hexToCss(shadeHex(palette.main, 0.72));
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.roundRect(cx - 11, bottomY - 41, 23, 10, 4);
    ctx.fill();
    ctx.stroke();

    // Tarnished clasp pin
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(cx + 1, bottomY - 31, 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Crisp gothic ink outline
    bodyPath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  });

  cloakTextureCache.set(key, tex);
  return tex;
};

/** Low-pulled ominous hood & grounded gothic headgear (deep face shadow, NO goofy cute eyes!) */
const getHeadTexture = (palette: CloakPalette, hat: HatKind): Texture => {
  const key = `${palette.main}-${hat}`;
  const cached = headTextureCache.get(key);
  if (cached) return cached;

  const tex = bakeCanvasTexture(70, 70, 2, (ctx) => {
    const cx = 35;
    const cy = 44;
    const base = hexToCss(palette.main);
    const dark = hexToCss(shadeHex(palette.main, 0.56));
    const light = hexToCss(shadeHex(palette.main, 1.2));
    const accent = hexToCss(palette.accent);

    // Drooping pointed hood tail behind head
    if (hat === "deephood" || hat === "tattered" || hat === "shroud" || hat === "highcollar" || hat === "maskcowl") {
      ctx.fillStyle = dark;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 11);
      ctx.quadraticCurveTo(cx - 21, cy - 16, cx - 17, cy - 26);
      ctx.quadraticCurveTo(cx - 4, cy - 25, cx + 6, cy - 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Hooded head silhouette (slightly sharper/narrower, leaning forward)
    const headGrad = ctx.createRadialGradient(cx - 5, cy - 8, 2, cx, cy, 17);
    headGrad.addColorStop(0, light);
    headGrad.addColorStop(0.55, base);
    headGrad.addColorStop(1, dark);
    ctx.fillStyle = headGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy + 5);
    ctx.bezierCurveTo(cx - 16, cy - 10, cx - 8, cy - 17, cx + 1, cy - 16);
    ctx.bezierCurveTo(cx + 12, cy - 15, cx + 16, cy - 5, cx + 14, cy + 6);
    ctx.quadraticCurveTo(cx + 2, cy + 12, cx - 14, cy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Deep pitch-black shadowed face hollow beneath low pulled hood
    ctx.fillStyle = "#08060c";
    ctx.beginPath();
    ctx.ellipse(cx + 3, cy + 1.5, 9.2, 8.2, 0.08, 0, Math.PI * 2);
    ctx.fill();

    // Pulled-down heavy brow overhang of the hood (obscures upper face -> instant suspicion!)
    ctx.fillStyle = dark;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 3);
    ctx.quadraticCurveTo(cx + 4, cy - 6.5, cx + 14, cy - 1.5);
    ctx.quadraticCurveTo(cx + 4, cy - 1, cx - 8, cy - 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle lower mask/collar cloth covering chin on maskcowl/highcollar
    if (hat === "maskcowl" || hat === "highcollar") {
      ctx.fillStyle = hexToCss(shadeHex(palette.main, 0.65));
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy + 5);
      ctx.quadraticCurveTo(cx + 4, cy + 2, cx + 13, cy + 5);
      ctx.lineTo(cx + 11, cy + 10);
      ctx.quadraticCurveTo(cx + 2, cy + 11, cx - 7, cy + 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // === GROUNDED GOTHIC HEADGEAR ===
    switch (hat) {
      case "witchbrim": {
        // Crooked dark weathered brim hat
        ctx.fillStyle = "#1d1a24";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.ellipse(cx + 1, cy - 10, 22, 5.5, 0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 12, cy - 10);
        ctx.quadraticCurveTo(cx - 9, cy - 26, cx + 4, cy - 34);
        ctx.quadraticCurveTo(cx + 5, cy - 21, cx + 12, cy - 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx - 10, cy - 12);
        ctx.quadraticCurveTo(cx, cy - 9.5, cx + 10, cy - 12);
        ctx.stroke();
        break;
      }

      case "inquisitor": {
        // Low-pulled stern wide-brim witch-hunter hat (super suspicious!)
        ctx.fillStyle = "#221e24";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.ellipse(cx + 1, cy - 9, 22, 5.2, 0.05, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 11, cy - 9);
        ctx.lineTo(cx - 9, cy - 24);
        ctx.lineTo(cx + 10, cy - 24);
        ctx.lineTo(cx + 12, cy - 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.fillRect(cx - 10, cy - 14, 20, 3);
        ctx.fillStyle = "#141016";
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.3;
        ctx.strokeRect(cx + 1, cy - 14.5, 5, 4);
        break;
      }

      case "wolfpelt": {
        // Dark tattered wolf-pelt hood cowl with subtle pointed ear silhouettes
        for (const [ex, dir] of [
          [-8, -1],
          [8, 1],
        ] as const) {
          ctx.fillStyle = "#262229";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(cx + ex - 4 * dir, cy - 11);
          ctx.lineTo(cx + ex + 2 * dir, cy - 24);
          ctx.lineTo(cx + ex + 6 * dir, cy - 10);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        break;
      }

      case "deephood":
      case "tattered":
      case "shroud":
      case "highcollar":
      case "maskcowl":
        // Subtle moonlit crease on crown of hood
        ctx.strokeStyle = "rgba(210, 200, 185, 0.14)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx - 1, cy - 3, 12, Math.PI * 1.15, Math.PI * 1.68);
        ctx.stroke();
        break;
    }
  });

  headTextureCache.set(key, tex);
  return tex;
};

// ===== DARK GOTHIC EMOTE BUBBLES =====

const EMOTE_LABELS: Record<VillageEmote, string> = {
  wave: "HAIL",
  sus: "SUS",
  howl: "HOWL",
  point: "YOU!",
  alert: "WAIT!",
  sweat: "UH-OH",
};

const drawEmoteIcon = (emote: VillageEmote): Graphics => {
  const g = new Graphics();
  switch (emote) {
    case "wave": {
      g.roundRect(-6.5, -1, 13, 9.5, 3.5).fill({ color: 0xd9cbb0 }).stroke({ width: 1.4, color: INK_HEX });
      [-5, -1.6, 1.6, 5].forEach((fx, i) => {
        g.roundRect(fx - 1.5, -10.5 + Math.abs(i - 1.5) * 1.6, 3, 10.5, 1.5)
          .fill({ color: 0xd9cbb0 })
          .stroke({ width: 1.1, color: INK_HEX });
      });
      g.roundRect(-11, 1, 5.5, 3.4, 1.7).fill({ color: 0xd9cbb0 }).stroke({ width: 1.1, color: INK_HEX });
      break;
    }
    case "sus": {
      g.ellipse(-5.5, 0, 5.6, 3.2).fill({ color: 0xe6dac4 }).stroke({ width: 1.3, color: INK_HEX });
      g.ellipse(5.5, 0, 5.6, 3.2).fill({ color: 0xe6dac4 }).stroke({ width: 1.3, color: INK_HEX });
      g.circle(-3.8, 0, 1.8).fill({ color: INK_HEX });
      g.circle(7.2, 0, 1.8).fill({ color: INK_HEX });
      g.poly([-11, -6.5, 0, -3.2, 0, -1.5, -11, -4.8]).fill({ color: DRIED_CRIMSON });
      g.poly([0, -3.2, 11, -6.5, 11, -4.8, 0, -1.5]).fill({ color: DRIED_CRIMSON });
      break;
    }
    case "howl": {
      g.circle(0, 0, 9).fill({ color: ANTIQUE_GOLD }).stroke({ width: 1.4, color: INK_HEX });
      g.circle(4.8, -2.4, 7.4).fill({ color: 0x121017 });
      g.circle(8.5, -8, 1.3).fill({ color: BONE_TEXT });
      g.circle(-7.5, -7.5, 1.1).fill({ color: BONE_TEXT });
      break;
    }
    case "point": {
      g.roundRect(-11, -3, 14, 6, 2).fill({ color: BONE_TEXT }).stroke({ width: 1.3, color: INK_HEX });
      g.poly([1, -8, 12, 0, 1, 8]).fill({ color: ANTIQUE_GOLD }).stroke({ width: 1.3, color: INK_HEX });
      break;
    }
    case "alert": {
      g.poly([0, -11, 11, 8.5, -11, 8.5]).fill({ color: DRIED_CRIMSON }).stroke({ width: 1.4, color: INK_HEX });
      g.roundRect(-1.5, -5, 3, 7.8, 1.5).fill({ color: BONE_TEXT });
      g.circle(0, 5.4, 1.6).fill({ color: BONE_TEXT });
      break;
    }
    case "sweat": {
      g.poly([0, -11, 8, 2, -8, 2]).fill({ color: 0x5c8ab0 }).stroke({ width: 1.3, color: INK_HEX });
      g.circle(0, 3, 8).fill({ color: 0x5c8ab0 });
      g.ellipse(-2.8, 1, 2, 3.2).fill({ color: 0xcfe4f5, alpha: 0.55 });
      break;
    }
  }
  return g;
};

const buildEmoteBadge = (emote: VillageEmote): Container => {
  const badge = new Container();
  const frame = new Graphics()
    .roundRect(-28, -52, 56, 48, 11)
    .fill({ color: 0x110f16, alpha: 0.95 })
    .roundRect(-28, -52, 56, 48, 11)
    .stroke({ width: 1.8, color: ANTIQUE_GOLD, alpha: 0.85 })
    .poly([-5.5, -4.5, 5.5, -4.5, 0, 4])
    .fill({ color: 0x110f16, alpha: 0.95 })
    .moveTo(-5.5, -4)
    .lineTo(0, 4)
    .lineTo(5.5, -4)
    .stroke({ width: 1.8, color: ANTIQUE_GOLD, alpha: 0.85 });

  const icon = drawEmoteIcon(emote);
  icon.position.set(0, -33);

  const label = new Text({
    text: EMOTE_LABELS[emote],
    style: {
      fontFamily: UI_FONT,
      fontSize: 9,
      fill: BONE_TEXT,
      fontWeight: "700",
      letterSpacing: 0.9,
      padding: 3,
    },
  });
  label.anchor.set(0.5, 1);
  label.position.set(0, -7);
  badge.addChild(frame, icon, label);
  return badge;
};

interface DustPuff {
  g: Graphics;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
}

const EMOTE_DURATION = 2.8;
const EMOTE_BASE_Y = -80;

const truncateName = (name: string): string => (name.length > 13 ? `${name.slice(0, 12)}…` : name);

export const createRiggedAvatar = (playerId: string, name: string): VillageAvatarHandle => {
  const h = hashString(playerId);
  const palette = PALETTES[h % PALETTES.length] ?? PALETTES[0];
  const hat = HAT_KINDS[(h >>> 4) % HAT_KINDS.length] ?? "deephood";

  const root = new Container();

  // 1. Long dramatic ground shadow (plus directional cast shadow rotated away from campfire in update!)
  const castShadow = new Graphics()
    .ellipse(18, 0, 26, 7.5)
    .fill({ color: 0x050408, alpha: 0.44 });
  const baseShadow = new Graphics()
    .ellipse(0, 1, 17, 6.5)
    .fill({ color: 0x050408, alpha: 0.56 });

  // 2. Subtle tarnished bronze Local Player compass underfoot
  const localHalo = new Graphics()
    .ellipse(0, 1, 22, 9)
    .fill({ color: ANTIQUE_GOLD, alpha: 0.08 })
    .ellipse(0, 1, 22, 9)
    .stroke({ width: 1.6, color: ANTIQUE_GOLD, alpha: 0.65 });
  localHalo.visible = false;

  // 3. Subdued haunted-sage Ready Rune Ring underfoot
  const readyGroup = new Container();
  readyGroup.visible = false;
  const readyRing = new Graphics()
    .ellipse(0, 1, 25, 10.5)
    .fill({ color: HAUNTED_SAGE, alpha: 0.1 })
    .ellipse(0, 1, 25, 10.5)
    .stroke({ width: 1.6, color: HAUNTED_SAGE, alpha: 0.72 });
  readyGroup.addChild(readyRing);

  // 4. Subtle ash/dust footstep layer
  const dustLayer = new Container();
  const dustPuffs: DustPuff[] = [];

  // 5. Guarded, hunched gothic body rig
  const body = new Container();

  const footLeft = new Graphics()
    .ellipse(0, 0, 5, 2.8)
    .fill({ color: 0x1a1416 })
    .ellipse(0, 0, 5, 2.8)
    .stroke({ width: 1.6, color: INK_HEX });
  const footRight = new Graphics()
    .ellipse(0, 0, 5, 2.8)
    .fill({ color: 0x1a1416 })
    .ellipse(0, 0, 5, 2.8)
    .stroke({ width: 1.6, color: INK_HEX });
  footLeft.position.set(-5.5, -1);
  footRight.position.set(5.5, -1);

  const cloakSprite = new Sprite(getCloakTexture(palette, hat));
  cloakSprite.anchor.set(0.5, 0.88);
  cloakSprite.width = 60;
  cloakSprite.height = 62;
  cloakSprite.position.set(0, -1);

  // Low-hunched head & hood group
  const headGroup = new Container();
  headGroup.position.set(1.5, -40);

  const headSprite = new Sprite(getHeadTexture(palette, hat));
  headSprite.anchor.set(0.5, 0.64);
  headSprite.width = 70;
  headSprite.height = 70;
  headGroup.addChild(headSprite);

  // Very subtle narrow shadowed eye-glints hidden deep under the hood brim (NOT big bright cartoon eyes!)
  const eyes = new Container();
  eyes.position.set(3.2, 0.5);
  const eyeGlint = new Graphics()
    .ellipse(-3.2, 0, 1.5, 0.9)
    .fill({ color: 0xd9c296, alpha: 0.55 })
    .ellipse(3.2, 0, 1.5, 0.9)
    .fill({ color: 0xd9c296, alpha: 0.55 });
  eyes.addChild(eyeGlint);
  headGroup.addChild(eyes);

  // Small dim wrought-iron lantern held low and guarded near hip
  const lanternPivot = new Container();
  lanternPivot.position.set(14, -13);
  const lanternGlow = new Graphics()
    .circle(0, 7, 11)
    .fill({ color: 0xd98b34, alpha: 0.18 })
    .circle(0, 7, 5.5)
    .fill({ color: 0xf2ba63, alpha: 0.28 });
  lanternGlow.blendMode = "add";
  const lanternBody = new Graphics()
    .moveTo(0, 0)
    .lineTo(0, 3.5)
    .stroke({ width: 1.5, color: INK_HEX })
    .roundRect(-3.2, 3.5, 6.4, 7.5, 1.5)
    .fill({ color: 0xe6ad53 })
    .roundRect(-3.2, 3.5, 6.4, 7.5, 1.5)
    .stroke({ width: 1.6, color: INK_HEX })
    .poly([-4.2, 4, 0, 1, 4.2, 4])
    .fill({ color: 0x262129 })
    .stroke({ width: 1.3, color: INK_HEX });
  lanternPivot.addChild(lanternGlow, lanternBody);

  body.addChild(footLeft, footRight, cloakSprite, headGroup, lanternPivot);

  // 6. Tarnished antique-bronze jagged Host Crown
  const crown = new Graphics()
    .poly([-8, 0, -9.5, -10, -4, -5, 0, -13, 4, -5, 9.5, -10, 8, 0])
    .fill({ color: ANTIQUE_GOLD })
    .poly([-8, 0, -9.5, -10, -4, -5, 0, -13, 4, -5, 9.5, -10, 8, 0])
    .stroke({ width: 1.8, color: INK_HEX })
    .roundRect(-8, -2.5, 16, 3.5, 1)
    .fill({ color: 0x8a6a32 })
    .stroke({ width: 1.3, color: INK_HEX })
    .circle(0, -6.5, 1.7)
    .fill({ color: DRIED_CRIMSON });
  crown.position.set(1, hat === "witchbrim" || hat === "inquisitor" ? -74 : -63);
  crown.visible = false;

  // 7. Crisp dark obsidian Nameplate with muted haunted-sage checkmark
  const nameplate = new Container();
  const plateBg = new Graphics();
  const nameText = new Text({
    text: "",
    style: {
      fontFamily: UI_FONT,
      fontSize: 11.5,
      fill: BONE_TEXT,
      fontWeight: "600",
      letterSpacing: 0.35,
      padding: 4,
    },
  });
  nameText.anchor.set(0.5);
  const readyDot = new Graphics();
  readyDot.visible = false;
  nameplate.addChild(plateBg, readyDot, nameText);
  nameplate.position.set(0, 18);

  // 8. Emote Layer
  const emoteLayer = new Container();
  emoteLayer.visible = false;
  emoteLayer.position.set(0, EMOTE_BASE_Y);

  // 9. Sleep indicator (for Night phase)
  const sleepText = new Text({
    text: "zZz",
    style: { fontFamily: UI_FONT, fontSize: 10.5, fill: 0x8aa0bf, fontWeight: "700", padding: 3 },
  });
  sleepText.anchor.set(0.5);
  sleepText.position.set(16, -50);
  sleepText.visible = false;

  // 10. Role Badge (for Results phase)
  const roleBadge = new Container();
  const roleBadgeBg = new Graphics();
  const roleBadgeText = new Text({
    text: "",
    style: { fontFamily: DISPLAY_FONT, fontSize: 10, fill: BONE_TEXT, fontWeight: "700", letterSpacing: 1.1, padding: 3 },
  });
  roleBadgeText.anchor.set(0.5);
  roleBadge.addChild(roleBadgeBg, roleBadgeText);
  roleBadge.position.set(0, -76);
  roleBadge.visible = false;

  root.addChild(
    castShadow,
    baseShadow,
    localHalo,
    readyGroup,
    dustLayer,
    body,
    crown,
    sleepText,
    roleBadge,
    nameplate,
    emoteLayer,
  );

  // State
  let ready = false;
  let isLocal = false;
  let sleeping = false;
  let isMoving = false;
  let currentFacing: VillageFacing = "right";
  let emoteAge = EMOTE_DURATION;
  let emoteBadge: Container | null = null;
  let glanceCooldown = 2.0 + (h % 20) * 0.25;
  let glanceProgress = 0;
  let glanceDir = 1;
  let dustTimer = 0;
  let cachedName = name;

  const redrawNameplate = (): void => {
    nameText.text = truncateName(cachedName);
    const padLeft = ready ? 23 : 13;
    const padRight = 14;
    const w = Math.ceil(nameText.width) + padLeft + padRight;
    const hPx = 21;
    const borderColor = ready ? HAUNTED_SAGE : isLocal ? ANTIQUE_GOLD : 0x45404f;
    const borderAlpha = ready ? 0.9 : isLocal ? 0.78 : 0.65;

    plateBg
      .clear()
      .roundRect(-w / 2, -hPx / 2, w, hPx, 10.5)
      .fill({ color: 0x0e0d14, alpha: 0.88 })
      .roundRect(-w / 2, -hPx / 2, w, hPx, 10.5)
      .stroke({ width: 1.4, color: borderColor, alpha: borderAlpha });

    nameText.x = ready ? (padLeft - padRight) / 2 : 0;

    if (ready) {
      readyDot
        .clear()
        .circle(-w / 2 + 11, 0, 5.2)
        .fill({ color: HAUNTED_SAGE })
        .moveTo(-w / 2 + 8.6, 0.2)
        .lineTo(-w / 2 + 10.4, 2.1)
        .lineTo(-w / 2 + 13.4, -1.9)
        .stroke({ width: 1.7, color: 0x0a1610 });
      readyDot.visible = true;
    } else {
      readyDot.visible = false;
    }
  };

  const setName = (value: string): void => {
    cachedName = value;
    redrawNameplate();
  };
  setName(name);

  const setStatus = (status: VillageAvatarStatus): void => {
    ready = status.isReady;
    isLocal = status.isLocal;
    readyGroup.visible = status.isReady && !sleeping;
    localHalo.visible = status.isLocal;
    crown.visible = status.isHost;
    root.alpha = status.isConnected ? 1 : 0.45;
    redrawNameplate();
  };

  const setSleeping = (value: boolean): void => {
    sleeping = value;
    sleepText.visible = value;
    eyes.alpha = value ? 0.05 : 1;
    lanternPivot.visible = !value;
    readyGroup.visible = ready && !value;
    headGroup.y = value ? -34 : -40;
    body.scale.y = value ? 0.88 : 1;
  };

  const setRoleBadge = (role: string | null, color = ANTIQUE_GOLD): void => {
    if (!role) {
      roleBadge.visible = false;
      return;
    }
    roleBadgeText.text = role.toUpperCase();
    const w = roleBadgeText.width + 16;
    roleBadgeBg
      .clear()
      .roundRect(-w / 2, -9, w, 18, 9)
      .fill({ color: 0x0f0d16, alpha: 0.94 })
      .roundRect(-w / 2, -9, w, 18, 9)
      .stroke({ width: 1.5, color, alpha: 0.9 });
    roleBadge.visible = true;
  };

  const setPose = (facing: VillageFacing, moving: boolean, elapsedSec: number): void => {
    currentFacing = facing;
    isMoving = moving;
    const dir = facing === "left" ? -1 : 1;
    body.scale.x = dir;

    // Orient long firelight cast shadow outward away from central bonfire (600, 428)
    const dxFire = root.x - 600;
    const dyFire = root.y - 428;
    const distFire = Math.hypot(dxFire, dyFire);
    if (distFire > 10) {
      castShadow.rotation = Math.atan2(dyFire, dxFire);
      castShadow.scale.set(0.85 + Math.min(0.65, distFire / 420), 1);
      castShadow.alpha = Math.max(0.18, 0.52 - distFire / 900);
    }

    if (sleeping) {
      const slowBreath = Math.sin(elapsedSec * 1.5);
      body.scale.y = 0.87 + slowBreath * 0.018;
      body.y = 2;
      body.rotation = 0;
      return;
    }

    if (moving) {
      // Stealthy hunched-forward prowl stride (guarded, NOT cheerful bounce!)
      const cycle = elapsedSec * 12.2;
      const step = Math.sin(cycle);
      const lift = Math.abs(step);
      body.y = -lift * 2.6;
      body.rotation = 0.055 + step * 0.04; // slight forward stealth lean
      body.scale.y = 0.98 + (lift - 0.5) * 0.04;
      headGroup.y = -39 - lift * 0.8;
      headGroup.rotation = 0.04 - step * 0.025;
      footRight.x = 5.2 + Math.cos(cycle) * 4.5;
      footRight.y = -1 - Math.max(0, step) * 3.4;
      footLeft.x = -5.2 - Math.cos(cycle) * 4.5;
      footLeft.y = -1 - Math.max(0, -step) * 3.4;
      lanternPivot.rotation = -0.14 + Math.sin(cycle - 0.6) * 0.18;
      baseShadow.scale.set(1 - lift * 0.08, 1 - lift * 0.06);
    } else {
      // Guarded, uneasy idle stance (slight hunched shoulders, subtle weight shift)
      const breath = Math.sin(elapsedSec * 1.9 + (h % 10));
      body.y = 0;
      body.rotation = 0.025 + Math.sin(elapsedSec * 0.85 + (h % 7)) * 0.014;
      body.scale.y = 1 + breath * 0.018;
      headGroup.y = -40 + breath * 0.5;
      footLeft.position.set(-5.5, -1);
      footRight.position.set(5.5, -1);
      lanternPivot.rotation = Math.sin(elapsedSec * 1.6 + (h % 7)) * 0.05;
      baseShadow.scale.set(1, 1);
    }

    crown.y = (hat === "witchbrim" || hat === "inquisitor" ? -74 : -63) + body.y * 0.85;
  };

  const showEmote = (emote: VillageEmote): void => {
    if (emoteBadge) {
      emoteLayer.removeChild(emoteBadge);
      emoteBadge.destroy({ children: true });
    }
    emoteBadge = buildEmoteBadge(emote);
    emoteLayer.addChild(emoteBadge);
    emoteAge = 0;
    emoteLayer.visible = true;
    emoteLayer.scale.set(0);
    emoteLayer.alpha = 1;
  };

  const update = (elapsedSec: number, deltaSec: number): void => {
    // 1. Suspicious subtle hood glance (checking sideways at other villagers!)
    if (!sleeping && !isMoving) {
      glanceCooldown -= deltaSec;
      if (glanceCooldown <= 0) {
        glanceProgress += deltaSec / 0.9;
        if (glanceProgress >= 1) {
          glanceProgress = 0;
          glanceDir = -glanceDir;
          glanceCooldown = 3.2 + ((hashString(`${playerId}:${Math.floor(elapsedSec)}`) % 35) / 10);
          headGroup.rotation = 0;
          eyes.x = 3.2;
        } else {
          const wave = Math.sin(glanceProgress * Math.PI);
          headGroup.rotation = glanceDir * wave * 0.075;
          eyes.x = 3.2 + glanceDir * wave * 1.6;
        }
      }
    } else {
      eyes.x = 3.2;
    }

    // 2. Subtle dark dust wisps on footsteps
    if (isMoving && !sleeping) {
      dustTimer -= deltaSec;
      if (dustTimer <= 0) {
        dustTimer = 0.2;
        const puff = new Graphics().circle(0, 0, 2.8).fill({ color: 0x8f8375, alpha: 0.3 });
        const dir = currentFacing === "left" ? 1 : -1;
        puff.position.set(dir * 6 + (Math.random() - 0.5) * 4, 0);
        dustLayer.addChild(puff);
        dustPuffs.push({
          g: puff,
          vx: dir * (9 + Math.random() * 8),
          vy: -6 - Math.random() * 6,
          age: 0,
          maxAge: 0.4,
        });
      }
    }
    for (let i = dustPuffs.length - 1; i >= 0; i -= 1) {
      const p = dustPuffs[i];
      p.age += deltaSec;
      const t = clamp01(p.age / p.maxAge);
      p.g.x += p.vx * deltaSec;
      p.g.y += p.vy * deltaSec;
      p.g.scale.set(1 + t * 0.8);
      p.g.alpha = (1 - t) * 0.34;
      if (t >= 1) {
        dustLayer.removeChild(p.g);
        p.g.destroy();
        dustPuffs.splice(i, 1);
      }
    }

    // 3. Subdued ready ring pulse
    if (ready && !sleeping) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 2.4);
      readyRing.alpha = 0.48 + pulse * 0.32;
      readyRing.scale.set(1 + pulse * 0.04);
    }

    if (isLocal) {
      localHalo.alpha = 0.6 + 0.2 * Math.sin(elapsedSec * 2.2);
    }

    // 4. Dim personal lantern flicker
    const flicker =
      0.78 + 0.14 * Math.sin(elapsedSec * 9.5 + (h % 5)) + 0.08 * Math.sin(elapsedSec * 19.3);
    lanternGlow.alpha = flicker;
    lanternGlow.scale.set(0.92 + flicker * 0.12);

    if (sleeping) {
      const zPulse = (elapsedSec * 0.65) % 1;
      sleepText.position.set(16 + Math.sin(elapsedSec * 2) * 2.2, -46 - zPulse * 10);
      sleepText.alpha = Math.sin(zPulse * Math.PI) * 0.82;
    }

    if (emoteLayer.visible) {
      emoteAge += deltaSec;
      if (emoteAge >= EMOTE_DURATION) {
        emoteLayer.visible = false;
        return;
      }
      const popT = clamp01(emoteAge / 0.28);
      const c1 = 1.70158;
      const c3 = c1 + 1;
      const eased = 1 + c3 * Math.pow(popT - 1, 3) + c1 * Math.pow(popT - 1, 2);
      emoteLayer.scale.set(eased);
      emoteLayer.y = EMOTE_BASE_Y - Math.min(emoteAge, 1.1) * 5 - Math.sin(emoteAge * 3) * 1.2;
      emoteLayer.alpha = clamp01((EMOTE_DURATION - emoteAge) / 0.45);
    }
  };

  return { root, setName, setStatus, setSleeping, setRoleBadge, setPose, showEmote, update };
};
