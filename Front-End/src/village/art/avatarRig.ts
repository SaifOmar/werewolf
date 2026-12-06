import { Container, Graphics, Sprite, Text, type Texture } from "pixi.js";
import type { VillageEmote, VillageFacing } from "@werewolf/shared";
import type { VillageAvatarHandle, VillageAvatarStatus } from "../types";
import {
  bakeCanvasTexture,
  clamp01,
  CRIMSON_HEX,
  EMERALD_HEX,
  GOLD_HEX,
  hashString,
  hexToCss,
  INK,
  INK_HEX,
  PARCHMENT_HEX,
  shadeHex,
} from "./prng";

interface CloakPalette {
  main: number;
  accent: number;
  trim: number;
}

const PALETTES: readonly CloakPalette[] = [
  { main: 0xc4374c, accent: 0xf4c95d, trim: 0xf28d8d }, // Crimson Ember
  { main: 0x2d8a5b, accent: 0xf0c966, trim: 0x7be0ab }, // Forest Emerald
  { main: 0x3866bf, accent: 0x9fd8ff, trim: 0x87b3ff }, // Cobalt Twilight
  { main: 0x8544a8, accent: 0xf2c962, trim: 0xd194f0 }, // Amethyst Plum
  { main: 0xd49028, accent: 0xfff0b5, trim: 0xffd27a }, // Marigold Gold
  { main: 0x248f99, accent: 0xf0c966, trim: 0x7be3eb }, // Lagoon Teal
  { main: 0xc24876, accent: 0xffdf94, trim: 0xf799be }, // Berry Rose
  { main: 0x566ea6, accent: 0xf0c966, trim: 0xa2bce8 }, // Slate Indigo
  { main: 0xc75e32, accent: 0xffdf94, trim: 0xf5a67a }, // Terracotta Rust
  { main: 0x5c915e, accent: 0xf2d178, trim: 0xa9db9f }, // Sage Moss
  { main: 0x544bc2, accent: 0x9ce3ff, trim: 0xa09bff }, // Deep Violet
  { main: 0xd96b55, accent: 0xfff0b5, trim: 0xffb39e }, // Coral Sunset
];

type HatKind = "hood" | "witch" | "feather" | "wolfears" | "druid" | "beret" | "widebrim" | "scarfhood";
const HAT_KINDS: readonly HatKind[] = [
  "hood",
  "witch",
  "feather",
  "wolfears",
  "druid",
  "beret",
  "widebrim",
  "scarfhood",
];

const UI_FONT = "Lexend, -apple-system, BlinkMacSystemFont, sans-serif";
const DISPLAY_FONT = "Alyamama, Cinzel, Georgia, serif";

const cloakTextureCache = new Map<string, Texture>();
const hatTextureCache = new Map<string, Texture>();

const getCloakTexture = (palette: CloakPalette, hasScarf: boolean): Texture => {
  const key = `${palette.main}-${hasScarf ? 1 : 0}`;
  const cached = cloakTextureCache.get(key);
  if (cached) return cached;

  const tex = bakeCanvasTexture(56, 54, 2, (ctx) => {
    const cx = 28;
    const bottomY = 46;
    const base = hexToCss(palette.main);
    const dark = hexToCss(shadeHex(palette.main, 0.62));
    const light = hexToCss(shadeHex(palette.main, 1.25));
    const trim = hexToCss(palette.trim);
    const accent = hexToCss(palette.accent);

    // Rounded chibi bell-cloak body
    const bodyPath = () => {
      ctx.beginPath();
      ctx.moveTo(cx - 17, bottomY - 2);
      ctx.bezierCurveTo(cx - 19, bottomY - 18, cx - 13, bottomY - 30, cx - 9, bottomY - 33);
      ctx.lineTo(cx + 9, bottomY - 33);
      ctx.bezierCurveTo(cx + 13, bottomY - 30, cx + 19, bottomY - 18, cx + 17, bottomY - 2);
      ctx.quadraticCurveTo(cx, bottomY + 5, cx - 17, bottomY - 2);
      ctx.closePath();
    };

    bodyPath();
    const grad = ctx.createLinearGradient(cx - 17, bottomY - 32, cx + 17, bottomY);
    grad.addColorStop(0, light);
    grad.addColorStop(0.42, base);
    grad.addColorStop(1, dark);
    ctx.fillStyle = grad;
    ctx.fill();

    // Draped shadow fold on cloak
    ctx.save();
    bodyPath();
    ctx.clip();
    ctx.fillStyle = "rgba(14, 10, 24, 0.28)";
    ctx.beginPath();
    ctx.moveTo(cx - 3, bottomY - 33);
    ctx.quadraticCurveTo(cx - 12, bottomY - 16, cx - 16, bottomY + 4);
    ctx.lineTo(cx - 2, bottomY + 4);
    ctx.quadraticCurveTo(cx - 4, bottomY - 14, cx + 1, bottomY - 33);
    ctx.closePath();
    ctx.fill();

    // Embroidered hem band
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 18, bottomY - 5);
    ctx.quadraticCurveTo(cx, bottomY + 1.5, cx + 18, bottomY - 5);
    ctx.stroke();

    // Shoulder mantle / capelet
    ctx.fillStyle = hexToCss(shadeHex(palette.main, 0.85));
    ctx.beginPath();
    ctx.moveTo(cx - 16, bottomY - 22);
    ctx.quadraticCurveTo(cx, bottomY - 15, cx + 16, bottomY - 22);
    ctx.lineTo(cx + 12, bottomY - 34);
    ctx.lineTo(cx - 12, bottomY - 34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Cozy scarf if variant
    if (hasScarf) {
      ctx.fillStyle = accent;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(cx - 12, bottomY - 33, 24, 8, 4);
      ctx.fill();
      ctx.stroke();
      // Hanging scarf tail
      ctx.beginPath();
      ctx.roundRect(cx + 3, bottomY - 28, 7, 17, 3);
      ctx.fill();
      ctx.stroke();
    } else {
      // Ornate golden cloak brooch clasp
      ctx.fillStyle = accent;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, bottomY - 25, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Outer crisp ink outline
    bodyPath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  });

  cloakTextureCache.set(key, tex);
  return tex;
};

const getHeadAndHatTexture = (palette: CloakPalette, hat: HatKind): Texture => {
  const key = `${palette.main}-${hat}`;
  const cached = hatTextureCache.get(key);
  if (cached) return cached;

  const tex = bakeCanvasTexture(68, 66, 2, (ctx) => {
    const cx = 34;
    const cy = 42;
    const base = hexToCss(palette.main);
    const dark = hexToCss(shadeHex(palette.main, 0.62));
    const light = hexToCss(shadeHex(palette.main, 1.24));
    const accent = hexToCss(palette.accent);

    // Pointed hood tip behind head for hooded styles
    if (hat === "hood" || hat === "scarfhood" || hat === "druid") {
      ctx.fillStyle = dark;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 12);
      ctx.quadraticCurveTo(cx - 17, cy - 22, cx - 12, cy - 26);
      ctx.quadraticCurveTo(cx - 1, cy - 24, cx + 6, cy - 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Round stylized hood / head volume
    const headGrad = ctx.createRadialGradient(cx - 5, cy - 8, 2, cx, cy, 18);
    headGrad.addColorStop(0, light);
    headGrad.addColorStop(0.55, base);
    headGrad.addColorStop(1, dark);
    ctx.fillStyle = headGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 15.5, 14.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner shadowed face oval (shifted slightly forward/right for 3/4 appeal)
    ctx.fillStyle = "#140e1f";
    ctx.strokeStyle = hexToCss(shadeHex(palette.main, 0.45));
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx + 1.5, cy + 1.5, 10.8, 9.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Subtle warm cheek tint inside hood
    ctx.fillStyle = "rgba(255, 160, 120, 0.08)";
    ctx.beginPath();
    ctx.ellipse(cx + 1.5, cy + 5.5, 7, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // === DISTINCT HAT / HEADGEAR ===
    switch (hat) {
      case "witch": {
        // Curved alchemist / witch brim hat
        ctx.fillStyle = "#2b213a";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        // Brim
        ctx.beginPath();
        ctx.ellipse(cx, cy - 11, 22, 6.2, -0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Curved cone
        ctx.beginPath();
        ctx.moveTo(cx - 13, cy - 11);
        ctx.quadraticCurveTo(cx - 8, cy - 28, cx + 8, cy - 35);
        ctx.quadraticCurveTo(cx + 6, cy - 22, cx + 13, cy - 11);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Gold buckle band
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(cx - 11, cy - 13);
        ctx.quadraticCurveTo(cx, cy - 10.5, cx + 11, cy - 13);
        ctx.stroke();
        break;
      }

      case "feather": {
        // Jaunty ranger cap + curved bright feather
        ctx.fillStyle = "#2e3d38";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.ellipse(cx - 1, cy - 11, 16, 6.5, -0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 14, cy - 11);
        ctx.quadraticCurveTo(cx - 4, cy - 26, cx + 12, cy - 13);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Bright curved feather
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(cx - 9, cy - 14);
        ctx.quadraticCurveTo(cx - 21, cy - 26, cx - 15, cy - 34);
        ctx.quadraticCurveTo(cx - 8, cy - 25, cx - 6, cy - 15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }

      case "wolfears": {
        // Fluffy dark wolf ears peeking out of the hood!
        for (const [ex, dir] of [
          [-9, -1],
          [9, 1],
        ] as const) {
          ctx.fillStyle = "#33293d";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.3;
          ctx.beginPath();
          ctx.moveTo(cx + ex - 4 * dir, cy - 11);
          ctx.lineTo(cx + ex + 3 * dir, cy - 26);
          ctx.lineTo(cx + ex + 7 * dir, cy - 10);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Inner ear tuft
          ctx.fillStyle = "#916b78";
          ctx.beginPath();
          ctx.moveTo(cx + ex - 1 * dir, cy - 12);
          ctx.lineTo(cx + ex + 2.5 * dir, cy - 21);
          ctx.lineTo(cx + ex + 4.5 * dir, cy - 12);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }

      case "druid": {
        // Emerald leaf wreath + golden berries
        for (let i = -3; i <= 3; i += 1) {
          const lx = cx + i * 4.5;
          const ly = cy - 12 + Math.abs(i) * 1.1;
          ctx.save();
          ctx.translate(lx, ly);
          ctx.rotate(i * 0.25);
          ctx.fillStyle = i % 2 === 0 ? "#42a86b" : "#2f7d52";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(0, 0, 4.8, 2.8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        for (const bx of [-7, 0, 7]) {
          ctx.fillStyle = "#ffcf54";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(cx + bx, cy - 13, 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        break;
      }

      case "beret": {
        // Cozy artist/villager tilted beret with little stem
        ctx.fillStyle = hexToCss(shadeHex(palette.main, 0.72));
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(cx - 2, cy - 14, 17, 8, -0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 3, cy - 22);
        ctx.lineTo(cx - 5, cy - 26);
        ctx.stroke();
        break;
      }

      case "widebrim": {
        // Lantern-keeper / Pilgrim wide-brim hat
        ctx.fillStyle = "#3a2e38";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(cx, cy - 11, 21, 5.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(cx - 11, cy - 24, 22, 14, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.fillRect(cx - 10, cy - 15, 20, 3.2);
        break;
      }

      case "hood":
      case "scarfhood":
        // Clean hood stitch highlight
        ctx.strokeStyle = "rgba(255, 244, 220, 0.25)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(cx - 1, cy - 2, 12.5, Math.PI * 1.15, Math.PI * 1.75);
        ctx.stroke();
        break;
    }
  });

  hatTextureCache.set(key, tex);
  return tex;
};

// ===== EMOTE ICONS & BUBBLES =====

const EMOTE_LABELS: Record<VillageEmote, string> = {
  wave: "HI!",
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
      g.roundRect(-7, -1, 14, 10, 4).fill({ color: 0xffe4b8 }).stroke({ width: 1.5, color: INK_HEX });
      [-5.5, -1.8, 1.8, 5.5].forEach((fx, i) => {
        g.roundRect(fx - 1.6, -11 + Math.abs(i - 1.5) * 1.6, 3.2, 11, 1.6)
          .fill({ color: 0xffe4b8 })
          .stroke({ width: 1.2, color: INK_HEX });
      });
      g.roundRect(-12, 1, 6, 3.6, 1.8).fill({ color: 0xffe4b8 }).stroke({ width: 1.2, color: INK_HEX });
      break;
    }
    case "sus": {
      g.ellipse(-6, 0, 6.2, 4.4).fill({ color: 0xffffff }).stroke({ width: 1.4, color: INK_HEX });
      g.ellipse(6, 0, 6.2, 4.4).fill({ color: 0xffffff }).stroke({ width: 1.4, color: INK_HEX });
      g.circle(-4, 0, 2.3).fill({ color: INK_HEX });
      g.circle(8, 0, 2.3).fill({ color: INK_HEX });
      // Suspicious furrowed brows
      g.poly([-12, -7, 0, -4, 0, -2, -12, -5]).fill({ color: CRIMSON_HEX });
      g.poly([0, -4, 12, -7, 12, -5, 0, -2]).fill({ color: CRIMSON_HEX });
      break;
    }
    case "howl": {
      g.circle(0, 0, 9.5).fill({ color: GOLD_HEX }).stroke({ width: 1.5, color: INK_HEX });
      g.circle(5, -2.5, 7.8).fill({ color: 0x1b1528 });
      g.circle(9, -8.5, 1.5).fill({ color: 0xfff3c4 });
      g.circle(-8, -8, 1.2).fill({ color: 0xfff3c4 });
      break;
    }
    case "point": {
      g.roundRect(-12, -3.5, 15, 7, 2.5).fill({ color: 0xffe4b8 }).stroke({ width: 1.4, color: INK_HEX });
      g.poly([1, -9, 13, 0, 1, 9]).fill({ color: GOLD_HEX }).stroke({ width: 1.4, color: INK_HEX });
      break;
    }
    case "alert": {
      g.poly([0, -12, 12, 9, -12, 9]).fill({ color: CRIMSON_HEX }).stroke({ width: 1.5, color: INK_HEX });
      g.roundRect(-1.7, -5.5, 3.4, 8.5, 1.7).fill({ color: 0xffffff });
      g.circle(0, 5.8, 1.8).fill({ color: 0xffffff });
      break;
    }
    case "sweat": {
      g.poly([0, -12, 8.5, 2, -8.5, 2]).fill({ color: 0x69c6ff }).stroke({ width: 1.4, color: INK_HEX });
      g.circle(0, 3, 8.5).fill({ color: 0x69c6ff });
      g.ellipse(-3, 1, 2.2, 3.5).fill({ color: 0xffffff, alpha: 0.72 });
      break;
    }
  }
  return g;
};

const buildEmoteBadge = (emote: VillageEmote): Container => {
  const badge = new Container();
  const frame = new Graphics()
    .roundRect(-29, -54, 58, 50, 13)
    .fill({ color: 0x181326, alpha: 0.96 })
    .roundRect(-29, -54, 58, 50, 13)
    .stroke({ width: 2.2, color: GOLD_HEX })
    .roundRect(-26, -51, 52, 44, 10)
    .stroke({ width: 1, color: 0xfff2c2, alpha: 0.28 })
    .poly([-6, -5, 6, -5, 0, 4])
    .fill({ color: 0x181326, alpha: 0.96 })
    .moveTo(-6, -4)
    .lineTo(0, 4)
    .lineTo(6, -4)
    .stroke({ width: 2.2, color: GOLD_HEX });

  const icon = drawEmoteIcon(emote);
  icon.position.set(0, -34);

  const label = new Text({
    text: EMOTE_LABELS[emote],
    style: {
      fontFamily: UI_FONT,
      fontSize: 9.5,
      fill: PARCHMENT_HEX,
      fontWeight: "700",
      letterSpacing: 0.8,
    },
  });
  label.anchor.set(0.5, 1);
  label.position.set(0, -9);
  badge.addChild(frame, icon, label);
  return badge;
};

// ===== DUST PUFF PARTICLE =====
interface DustPuff {
  g: Graphics;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
}

const EMOTE_DURATION = 2.8;
const EMOTE_BASE_Y = -74;

const truncateName = (name: string): string => (name.length > 13 ? `${name.slice(0, 12)}…` : name);

export const createRiggedAvatar = (playerId: string, name: string): VillageAvatarHandle => {
  const h = hashString(playerId);
  const palette = PALETTES[h % PALETTES.length] ?? PALETTES[0];
  const hat = HAT_KINDS[(h >>> 4) % HAT_KINDS.length] ?? "hood";

  const root = new Container();

  // 1. Soft ground shadow
  const shadow = new Graphics()
    .ellipse(0, 1, 18, 7.5)
    .fill({ color: 0x090612, alpha: 0.46 })
    .ellipse(0, 1, 13, 5)
    .fill({ color: 0x090612, alpha: 0.32 });

  // 2. Local player compass ring
  const localHalo = new Graphics()
    .ellipse(0, 1, 24, 10)
    .fill({ color: GOLD_HEX, alpha: 0.14 })
    .ellipse(0, 1, 24, 10)
    .stroke({ width: 2, color: GOLD_HEX, alpha: 0.85 })
    .poly([0, 13, -4, 9, 4, 9])
    .fill({ color: GOLD_HEX, alpha: 0.95 });
  localHalo.visible = false;

  // 3. Rotating emerald Ready Rune Ring + sparkles
  const readyGroup = new Container();
  readyGroup.visible = false;
  const readyRing = new Graphics()
    .ellipse(0, 1, 27, 11.5)
    .fill({ color: EMERALD_HEX, alpha: 0.14 })
    .ellipse(0, 1, 27, 11.5)
    .stroke({ width: 2.2, color: EMERALD_HEX, alpha: 0.92 });
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    readyRing.circle(Math.cos(a) * 27, 1 + Math.sin(a) * 11.5, 2.4).fill({ color: 0x9effcb });
  }
  readyGroup.addChild(readyRing);

  const readySparks = Array.from({ length: 4 }, (_, i) => {
    const sp = new Graphics().circle(0, 0, 2).fill({ color: 0x8cffc5 });
    sp.blendMode = "add";
    readyGroup.addChild(sp);
    return { sp, phase: i * 0.25 };
  });

  // 4. Dust trail layer (behind feet)
  const dustLayer = new Container();
  const dustPuffs: DustPuff[] = [];

  // 5. Character animated body rig
  const body = new Container();

  const footLeft = new Graphics()
    .ellipse(0, 0, 5.2, 3.2)
    .fill({ color: 0x261b1e })
    .ellipse(0, 0, 5.2, 3.2)
    .stroke({ width: 1.8, color: INK_HEX });
  const footRight = new Graphics()
    .ellipse(0, 0, 5.2, 3.2)
    .fill({ color: 0x261b1e })
    .ellipse(0, 0, 5.2, 3.2)
    .stroke({ width: 1.8, color: INK_HEX });
  footLeft.position.set(-6, -1.5);
  footRight.position.set(6, -1.5);

  // Baked high-DPI cloak torso sprite
  const cloakSprite = new Sprite(getCloakTexture(palette, hat === "scarfhood"));
  cloakSprite.anchor.set(0.5, 0.88);
  cloakSprite.width = 56;
  cloakSprite.height = 54;
  cloakSprite.position.set(0, -1);

  // Head + Hat + Expressive Eyes group
  const headGroup = new Container();
  headGroup.position.set(0, -34);

  const headSprite = new Sprite(getHeadAndHatTexture(palette, hat));
  headSprite.anchor.set(0.5, 0.64);
  headSprite.width = 68;
  headSprite.height = 66;
  headGroup.addChild(headSprite);

  // Expressive glowing eyes (separate container so they blink & track!)
  const eyes = new Container();
  eyes.position.set(2, 1);

  const eyeLeft = new Container();
  eyeLeft.position.set(-4.2, 0);
  eyeLeft.addChild(
    new Graphics()
      .circle(0, 0, 4.4)
      .fill({ color: 0xffd86b, alpha: 0.26 })
      .ellipse(0, 0, 2.5, 3.3)
      .fill({ color: 0xfff8d6 })
      .circle(0.7, -0.7, 1.0)
      .fill({ color: 0xffffff }),
  );

  const eyeRight = new Container();
  eyeRight.position.set(4.2, 0);
  eyeRight.addChild(
    new Graphics()
      .circle(0, 0, 4.4)
      .fill({ color: 0xffd86b, alpha: 0.26 })
      .ellipse(0, 0, 2.5, 3.3)
      .fill({ color: 0xfff8d6 })
      .circle(0.7, -0.7, 1.0)
      .fill({ color: 0xffffff }),
  );
  eyes.addChild(eyeLeft, eyeRight);
  headGroup.addChild(eyes);

  // Swinging held brass lantern
  const lanternPivot = new Container();
  lanternPivot.position.set(16, -15);
  const lanternGlow = new Graphics()
    .circle(0, 7, 14)
    .fill({ color: 0xffb347, alpha: 0.24 })
    .circle(0, 7, 7)
    .fill({ color: 0xffe494, alpha: 0.35 });
  lanternGlow.blendMode = "add";
  const lanternBody = new Graphics()
    .moveTo(0, 0)
    .lineTo(0, 4)
    .stroke({ width: 1.6, color: INK_HEX })
    .roundRect(-3.6, 4, 7.2, 8.5, 2)
    .fill({ color: 0xffe28a })
    .roundRect(-3.6, 4, 7.2, 8.5, 2)
    .stroke({ width: 1.8, color: INK_HEX })
    .poly([-4.8, 4.5, 0, 1.2, 4.8, 4.5])
    .fill({ color: 0x3b2d38 })
    .stroke({ width: 1.4, color: INK_HEX });
  lanternPivot.addChild(lanternGlow, lanternBody);

  body.addChild(footLeft, footRight, cloakSprite, headGroup, lanternPivot);

  // 6. Ornate Gilded Host Crown (sits cleanly above headgear!)
  const crown = new Graphics()
    .poly([-9, 0, -10.5, -11, -4.5, -5.5, 0, -14, 4.5, -5.5, 10.5, -11, 9, 0])
    .fill({ color: GOLD_HEX })
    .poly([-9, 0, -10.5, -11, -4.5, -5.5, 0, -14, 4.5, -5.5, 10.5, -11, 9, 0])
    .stroke({ width: 2, color: INK_HEX })
    .roundRect(-9, -2.5, 18, 3.8, 1.5)
    .fill({ color: 0xc9962c })
    .stroke({ width: 1.4, color: INK_HEX })
    .circle(0, -7, 2)
    .fill({ color: CRIMSON_HEX });
  crown.position.set(0, hat === "witch" ? -68 : -58);
  crown.visible = false;

  // 7. Sleek Modern Nameplate with Ready Checkmark Pill
  const nameplate = new Container();
  const plateBg = new Graphics();
  const nameText = new Text({
    text: "",
    style: {
      fontFamily: UI_FONT,
      fontSize: 11.5,
      fill: PARCHMENT_HEX,
      fontWeight: "600",
      letterSpacing: 0.3,
      padding: 4,
    },
  });
  nameText.anchor.set(0.5);
  const readyDot = new Graphics();
  readyDot.visible = false;
  nameplate.addChild(plateBg, readyDot, nameText);
  nameplate.position.set(0, 18);

  // 8. Emote Bubble Layer
  const emoteLayer = new Container();
  emoteLayer.visible = false;
  emoteLayer.position.set(0, EMOTE_BASE_Y);

  // 9. Sleep indicator (for Night phase)
  const sleepText = new Text({
    text: "zZz",
    style: { fontFamily: UI_FONT, fontSize: 11, fill: 0xa6c4f5, fontWeight: "700" },
  });
  sleepText.anchor.set(0.5);
  sleepText.position.set(17, -46);
  sleepText.visible = false;

  // 10. Role Reveal Badge (for Results phase)
  const roleBadge = new Container();
  const roleBadgeBg = new Graphics();
  const roleBadgeText = new Text({
    text: "",
    style: { fontFamily: DISPLAY_FONT, fontSize: 10, fill: PARCHMENT_HEX, fontWeight: "700", letterSpacing: 1.1 },
  });
  roleBadgeText.anchor.set(0.5);
  roleBadge.addChild(roleBadgeBg, roleBadgeText);
  roleBadge.position.set(0, -68);
  roleBadge.visible = false;

  root.addChild(
    shadow,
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
  let blinkCooldown = 1.5 + (h % 25) * 0.14;
  let blinkProgress = 0;
  let dustTimer = 0;
  let cachedName = name;

  const redrawNameplate = (): void => {
    nameText.text = truncateName(cachedName);
    const padLeft = ready ? 24 : 13;
    const padRight = 14;
    const w = Math.ceil(nameText.width) + padLeft + padRight;
    const hPx = 21;
    const borderColor = ready ? EMERALD_HEX : isLocal ? GOLD_HEX : 0x6c5e80;
    const borderAlpha = ready ? 0.95 : isLocal ? 0.88 : 0.7;

    plateBg
      .clear()
      .roundRect(-w / 2, -hPx / 2, w, hPx, 10.5)
      .fill({ color: 0x120e1c, alpha: 0.88 })
      .roundRect(-w / 2, -hPx / 2, w, hPx, 10.5)
      .stroke({ width: 1.5, color: borderColor, alpha: borderAlpha });

    nameText.x = ready ? (padLeft - padRight) / 2 : 0;

    if (ready) {
      readyDot
        .clear()
        .circle(-w / 2 + 11.5, 0, 5.4)
        .fill({ color: EMERALD_HEX })
        .moveTo(-w / 2 + 9.0, 0.2)
        .lineTo(-w / 2 + 10.8, 2.2)
        .lineTo(-w / 2 + 14.0, -2.0)
        .stroke({ width: 1.8, color: 0x0b1f15 });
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
    eyes.alpha = value ? 0.08 : 1;
    lanternPivot.visible = !value;
    readyGroup.visible = ready && !value;
    // Hunched cozy sleep silhouette
    headGroup.y = value ? -29 : -34;
    body.scale.y = value ? 0.9 : 1;
  };

  const setRoleBadge = (role: string | null, color = GOLD_HEX): void => {
    if (!role) {
      roleBadge.visible = false;
      return;
    }
    roleBadgeText.text = role.toUpperCase();
    const w = roleBadgeText.width + 16;
    roleBadgeBg
      .clear()
      .roundRect(-w / 2, -9, w, 18, 9)
      .fill({ color: 0x130e1e, alpha: 0.94 })
      .roundRect(-w / 2, -9, w, 18, 9)
      .stroke({ width: 1.6, color, alpha: 0.95 });
    roleBadge.visible = true;
  };

  const setPose = (facing: VillageFacing, moving: boolean, elapsedSec: number): void => {
    currentFacing = facing;
    isMoving = moving;
    const dir = facing === "left" ? -1 : 1;
    body.scale.x = dir;

    if (sleeping) {
      const slowBreath = Math.sin(elapsedSec * 1.6);
      body.scale.y = 0.89 + slowBreath * 0.02;
      body.y = 2;
      body.rotation = 0;
      return;
    }

    if (moving) {
      const cycle = elapsedSec * 13.5;
      const step = Math.sin(cycle);
      const lift = Math.abs(step);
      // Bouncy squash-and-stretch stride!
      body.y = -lift * 4.5;
      body.rotation = step * 0.065;
      body.scale.y = 1 + (lift - 0.45) * 0.07;
      headGroup.y = -34 - lift * 1.4;
      headGroup.rotation = -step * 0.04;
      // Alternating opposing foot stride
      footRight.x = 5.5 + Math.cos(cycle) * 4.2;
      footRight.y = -1.5 - Math.max(0, step) * 4.2;
      footLeft.x = -5.5 - Math.cos(cycle) * 4.2;
      footLeft.y = -1.5 - Math.max(0, -step) * 4.2;
      // Swinging lantern pendulum
      lanternPivot.rotation = -0.18 + Math.sin(cycle - 0.7) * 0.24;
      shadow.scale.set(1 - lift * 0.14, 1 - lift * 0.1);
    } else {
      const breath = Math.sin(elapsedSec * 2.4 + (h % 10));
      body.y = 0;
      body.rotation = 0;
      body.scale.y = 1 + breath * 0.025;
      headGroup.y = -34 + breath * 0.6;
      headGroup.rotation = 0;
      footLeft.position.set(-5.5, -1.5);
      footRight.position.set(5.5, -1.5);
      lanternPivot.rotation = Math.sin(elapsedSec * 2.1 + (h % 7)) * 0.07;
      shadow.scale.set(1, 1);
    }

    crown.y = (hat === "witch" ? -68 : -58) + body.y * 0.85;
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
    // 1. Natural eye blink animation
    if (!sleeping) {
      blinkCooldown -= deltaSec;
      if (blinkCooldown <= 0) {
        blinkProgress += deltaSec / 0.15;
        if (blinkProgress >= 1) {
          blinkProgress = 0;
          blinkCooldown = 2.4 + ((hashString(`${playerId}:${Math.floor(elapsedSec)}`) % 30) / 10);
          eyes.scale.y = 1;
        } else {
          const closed = Math.sin(blinkProgress * Math.PI);
          eyes.scale.y = Math.max(0.12, 1 - closed * 0.88);
        }
      }
    }

    // 2. Footstep dust puffs while walking
    if (isMoving && !sleeping) {
      dustTimer -= deltaSec;
      if (dustTimer <= 0) {
        dustTimer = 0.17;
        const puff = new Graphics().circle(0, 0, 3.2).fill({ color: 0xd9cbb8, alpha: 0.45 });
        const dir = currentFacing === "left" ? 1 : -1;
        puff.position.set(dir * 7 + (Math.random() - 0.5) * 4, 0);
        dustLayer.addChild(puff);
        dustPuffs.push({
          g: puff,
          vx: dir * (10 + Math.random() * 10),
          vy: -8 - Math.random() * 8,
          age: 0,
          maxAge: 0.42,
        });
      }
    }
    for (let i = dustPuffs.length - 1; i >= 0; i -= 1) {
      const p = dustPuffs[i];
      p.age += deltaSec;
      const t = clamp01(p.age / p.maxAge);
      p.g.x += p.vx * deltaSec;
      p.g.y += p.vy * deltaSec;
      p.g.scale.set(1 + t * 0.9);
      p.g.alpha = (1 - t) * 0.5;
      if (t >= 1) {
        dustLayer.removeChild(p.g);
        p.g.destroy();
        dustPuffs.splice(i, 1);
      }
    }

    // 3. Ready emerald aura pulse + rising sparkles
    if (ready && !sleeping) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 3.1);
      readyRing.alpha = 0.55 + pulse * 0.42;
      readyRing.scale.set(1 + pulse * 0.06);
      readySparks.forEach((s, idx) => {
        const t = (elapsedSec * 0.55 + s.phase) % 1;
        const angle = idx * 1.57 + elapsedSec * 0.8;
        s.sp.position.set(Math.cos(angle) * 20, -t * 42);
        s.sp.alpha = Math.sin(t * Math.PI) * 0.85;
        s.sp.scale.set(1 - t * 0.5);
      });
    }

    // 4. Local halo gentle shimmer
    if (isLocal) {
      localHalo.alpha = 0.72 + 0.24 * Math.sin(elapsedSec * 2.8);
    }

    // 5. Lantern flicker
    const flicker =
      0.82 + 0.14 * Math.sin(elapsedSec * 10.5 + (h % 5)) + 0.08 * Math.sin(elapsedSec * 21.3);
    lanternGlow.alpha = flicker;
    lanternGlow.scale.set(0.92 + flicker * 0.16);

    // 6. Sleep float
    if (sleeping) {
      const zPulse = (elapsedSec * 0.65) % 1;
      sleepText.position.set(16 + Math.sin(elapsedSec * 2) * 2.5, -42 - zPulse * 11);
      sleepText.alpha = Math.sin(zPulse * Math.PI) * 0.88;
    }

    // 7. Elastic Emote Bubble animation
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
      emoteLayer.y = EMOTE_BASE_Y - Math.min(emoteAge, 1.1) * 5 - Math.sin(emoteAge * 3.2) * 1.4;
      emoteLayer.alpha = clamp01((EMOTE_DURATION - emoteAge) / 0.45);
    }
  };

  return { root, setName, setStatus, setSleeping, setRoleBadge, setPose, showEmote, update };
};
