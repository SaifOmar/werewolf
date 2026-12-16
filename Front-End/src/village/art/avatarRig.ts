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
  rim: string;
}

// Curated Turn-2 muted-yet-distinct dark-horror cloak palettes (clearly distinguishable in multiplayer!)
const PALETTES: readonly CloakPalette[] = [
  { main: 0x8a7038, rim: "#c4b078" }, // Mustard Ochre (Saif)
  { main: 0x45664c, rim: "#8eb59a" }, // Moss Green (Nour)
  { main: 0x525b66, rim: "#96adc4" }, // Ash Slate (Kareem)
  { main: 0x6e3539, rim: "#b57a7e" }, // Oxblood Red (Omar)
  { main: 0x785334, rim: "#bd9673" }, // Burnt Amber (Ziad)
  { main: 0x3a6166, rim: "#84b0b8" }, // Deep Teal (Mona)
  { main: 0x66495f, rim: "#ab8ca6" }, // Dusty Plum (Lina)
  { main: 0x3d4d6e, rim: "#8ba4cc" }, // Storm Indigo
  { main: 0x5a613c, rim: "#9fa87b" }, // Withered Olive
  { main: 0x784632, rim: "#bd8870" }, // Rust Iron
  { main: 0x484754, rim: "#8f92ab" }, // Charcoal Slate
  { main: 0x736c60, rim: "#b5b0a4" }, // Weathered Bone
];

type HoodKind = "floppy" | "witchtip" | "widebrim" | "tattered";
const HOOD_KINDS: readonly HoodKind[] = ["floppy", "floppy", "witchtip", "widebrim", "tattered", "floppy"];

const UI_FONT = "Lexend, -apple-system, BlinkMacSystemFont, sans-serif";
const DISPLAY_FONT = "Alyamama, Cinzel, Georgia, serif";
const ANTIQUE_GOLD = 0xc9a356;
const HAUNTED_SAGE = 0x5d9c76;
const DRIED_CRIMSON = 0xa83b45;
const BONE_TEXT = 0xe8dfd0;

const cloakTextureCache = new Map<number, Texture>();
const hoodTextureCache = new Map<string, Texture>();

/** Piece 2 + 3: Simple sweeping A-line bell cloak + chunky hunched shoulder mantle (zero complex arms!) */
const getCloakTexture = (palette: CloakPalette): Texture => {
  const cached = cloakTextureCache.get(palette.main);
  if (cached) return cached;

  const tex = bakeCanvasTexture(68, 66, 2, (ctx) => {
    const cx = 34;
    const bottomY = 56;
    const base = hexToCss(palette.main);
    const dark = hexToCss(shadeHex(palette.main, 0.58));
    const deep = hexToCss(shadeHex(palette.main, 0.36));
    const light = hexToCss(shadeHex(palette.main, 1.2));

    // Sweeping flared bell cloak body (clean 2D cut-out silhouette!)
    const bodyPath = () => {
      ctx.beginPath();
      ctx.moveTo(cx - 20, bottomY);
      ctx.bezierCurveTo(cx - 21, bottomY - 17, cx - 16, bottomY - 34, cx - 9, bottomY - 40);
      ctx.lineTo(cx + 10, bottomY - 40);
      ctx.bezierCurveTo(cx + 16, bottomY - 34, cx + 21, bottomY - 16, cx + 19, bottomY);
      ctx.quadraticCurveTo(cx + 9, bottomY + 4, cx + 2, bottomY + 1);
      ctx.lineTo(cx, bottomY - 7); // classic parted cloak slit in front!
      ctx.lineTo(cx - 3, bottomY + 2);
      ctx.quadraticCurveTo(cx - 12, bottomY + 5, cx - 20, bottomY);
      ctx.closePath();
    };

    bodyPath();
    const grad = ctx.createLinearGradient(cx - 20, bottomY - 40, cx + 20, bottomY + 4);
    grad.addColorStop(0, light);
    grad.addColorStop(0.45, base);
    grad.addColorStop(1, dark);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    bodyPath();
    ctx.clip();

    // Inner dark shadow inside parted cloak front
    ctx.fillStyle = deep;
    ctx.beginPath();
    ctx.moveTo(cx - 2, bottomY - 26);
    ctx.lineTo(cx + 4, bottomY + 4);
    ctx.lineTo(cx - 5, bottomY + 4);
    ctx.closePath();
    ctx.fill();

    // Clean vertical draped fold shadow on back/left side
    ctx.fillStyle = "rgba(10, 11, 18, 0.28)";
    ctx.beginPath();
    ctx.moveTo(cx - 7, bottomY - 40);
    ctx.quadraticCurveTo(cx - 15, bottomY - 18, cx - 20, bottomY + 4);
    ctx.lineTo(cx - 8, bottomY + 4);
    ctx.quadraticCurveTo(cx - 9, bottomY - 18, cx - 3, bottomY - 40);
    ctx.closePath();
    ctx.fill();

    // Subtle cool moonlight rim along left outer cloak slope
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 19, bottomY - 1);
    ctx.bezierCurveTo(cx - 19, bottomY - 16, cx - 15, bottomY - 32, cx - 9, bottomY - 39);
    ctx.stroke();

    // Chunky hunched shoulder mantle / capelet draping over chest
    const mantlePath = () => {
      ctx.beginPath();
      ctx.moveTo(cx - 17, bottomY - 23);
      ctx.quadraticCurveTo(cx - 1, bottomY - 15, cx + 17, bottomY - 24);
      ctx.bezierCurveTo(cx + 16, bottomY - 33, cx + 12, bottomY - 40, cx + 8, bottomY - 42);
      ctx.lineTo(cx - 9, bottomY - 42);
      ctx.bezierCurveTo(cx - 14, bottomY - 39, cx - 17, bottomY - 32, cx - 17, bottomY - 23);
      ctx.closePath();
    };
    mantlePath();
    ctx.fillStyle = hexToCss(shadeHex(palette.main, 0.9));
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Small tarnished bronze cloak clasp
    ctx.fillStyle = "#c9a356";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx + 2, bottomY - 33, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    // Bold crisp ink outline
    bodyPath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  });

  cloakTextureCache.set(palette.main, tex);
  return tex;
};

/** Piece 1: Oversized slightly crooked/floppy hood with eerie pitch-black void face (NO glowing eyes!) */
const getHoodTexture = (palette: CloakPalette, kind: HoodKind): Texture => {
  const key = `${palette.main}-${kind}`;
  const cached = hoodTextureCache.get(key);
  if (cached) return cached;

  const tex = bakeCanvasTexture(78, 76, 2, (ctx) => {
    const cx = 39;
    const cy = 48;
    const base = hexToCss(palette.main);
    const dark = hexToCss(shadeHex(palette.main, 0.56));
    const light = hexToCss(shadeHex(palette.main, 1.22));

    // Oversized crooked/pointed hood outer shape (~40% of character height!)
    const hoodPath = () => {
      ctx.beginPath();
      if (kind === "witchtip") {
        // Tall dramatic crooked witch-tip hood (like Kareem in Turn 2!)
        ctx.moveTo(cx - 16, cy + 7);
        ctx.bezierCurveTo(cx - 19, cy - 8, cx - 13, cy - 22, cx - 4, cy - 30);
        ctx.quadraticCurveTo(cx + 4, cy - 38, cx + 11, cy - 31);
        ctx.quadraticCurveTo(cx + 4, cy - 22, cx + 12, cy - 13);
        ctx.bezierCurveTo(cx + 18, cy - 6, cx + 17, cy + 4, cx + 13, cy + 9);
        ctx.quadraticCurveTo(cx, cy + 14, cx - 16, cy + 7);
      } else {
        // Classic oversized drooping crooked medieval hood (Saif / Nour / Omar / Ziad / Lina!)
        ctx.moveTo(cx - 16, cy + 7);
        ctx.bezierCurveTo(cx - 21, cy - 7, cx - 14, cy - 21, cx - 4, cy - 24);
        ctx.quadraticCurveTo(cx - 13, cy - 27, cx - 16, cy - 20); // floppy tail peek
        ctx.moveTo(cx - 16, cy + 7);
        ctx.bezierCurveTo(cx - 20, cy - 8, cx - 12, cy - 22, cx + 2, cy - 21);
        ctx.bezierCurveTo(cx + 15, cy - 19, cx + 18, cy - 5, cx + 14, cy + 8);
        ctx.quadraticCurveTo(cx, cy + 14, cx - 16, cy + 7);
      }
      ctx.closePath();
    };

    // Drooping pointed tail behind hood for floppy/tattered styles
    if (kind === "floppy" || kind === "tattered") {
      ctx.fillStyle = dark;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy - 14);
      ctx.quadraticCurveTo(cx - 22, cy - 20, cx - 16, cy - 28);
      ctx.quadraticCurveTo(cx - 4, cy - 27, cx + 4, cy - 17);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    hoodPath();
    const grad = ctx.createLinearGradient(cx - 18, cy - 26, cx + 16, cy + 10);
    grad.addColorStop(0, light);
    grad.addColorStop(0.5, base);
    grad.addColorStop(1, dark);
    ctx.fillStyle = grad;
    ctx.fill();

    // Cool silver-blue moonlight rim along upper-left curve of the hood!
    ctx.save();
    hoodPath();
    ctx.clip();
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 15, cy + 2);
    ctx.bezierCurveTo(cx - 17, cy - 10, cx - 10, cy - 20, cx + 2, cy - 20);
    ctx.stroke();
    ctx.restore();

    hoodPath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.7;
    ctx.stroke();

    // Deep pitch-black hollow void face (ZERO glowing cartoon eyes — ominous & dark-comedy!)
    ctx.fillStyle = "#08090e";
    ctx.strokeStyle = hexToCss(shadeHex(palette.main, 0.4));
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + 1, cy - 11);
    ctx.bezierCurveTo(cx + 11, cy - 11, cx + 14, cy - 2, cx + 11, cy + 6);
    ctx.bezierCurveTo(cx + 6, cy + 11, cx - 4, cy + 8, cx - 5, cy + 1);
    ctx.bezierCurveTo(cx - 6, cy - 6, cx - 3, cy - 11, cx + 1, cy - 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Optional crooked wide-brimmed hat sitting over the hood (like Mona in Turn 2!)
    if (kind === "widebrim") {
      ctx.fillStyle = hexToCss(shadeHex(palette.main, 0.85));
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      // Wide crooked brim
      ctx.beginPath();
      ctx.ellipse(cx + 1, cy - 14, 24, 6.2, -0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Pointed crooked hat crown
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 14);
      ctx.quadraticCurveTo(cx - 8, cy - 28, cx + 6, cy - 33);
      ctx.quadraticCurveTo(cx + 6, cy - 22, cx + 12, cy - 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Moonlit hat top edge
      ctx.strokeStyle = palette.rim;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 16);
      ctx.quadraticCurveTo(cx - 6, cy - 26, cx + 4, cy - 31);
      ctx.stroke();
    }
  });

  hoodTextureCache.set(key, tex);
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
      g.roundRect(-6.5, -1, 13, 9.5, 3.5).fill({ color: 0xded3be }).stroke({ width: 1.4, color: INK_HEX });
      [-5, -1.6, 1.6, 5].forEach((fx, i) => {
        g.roundRect(fx - 1.5, -10.5 + Math.abs(i - 1.5) * 1.6, 3, 10.5, 1.5)
          .fill({ color: 0xded3be })
          .stroke({ width: 1.1, color: INK_HEX });
      });
      g.roundRect(-11, 1, 5.5, 3.4, 1.7).fill({ color: 0xded3be }).stroke({ width: 1.1, color: INK_HEX });
      break;
    }
    case "sus": {
      g.ellipse(-5.5, 0, 5.6, 3.2).fill({ color: BONE_TEXT }).stroke({ width: 1.3, color: INK_HEX });
      g.ellipse(5.5, 0, 5.6, 3.2).fill({ color: BONE_TEXT }).stroke({ width: 1.3, color: INK_HEX });
      g.circle(-3.8, 0, 1.8).fill({ color: INK_HEX });
      g.circle(7.2, 0, 1.8).fill({ color: INK_HEX });
      g.poly([-11, -6.5, 0, -3.2, 0, -1.5, -11, -4.8]).fill({ color: DRIED_CRIMSON });
      g.poly([0, -3.2, 11, -6.5, 11, -4.8, 0, -1.5]).fill({ color: DRIED_CRIMSON });
      break;
    }
    case "howl": {
      g.circle(0, 0, 9).fill({ color: ANTIQUE_GOLD }).stroke({ width: 1.4, color: INK_HEX });
      g.circle(4.8, -2.4, 7.4).fill({ color: 0x12141c });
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
      g.poly([0, -11, 8, 2, -8, 2]).fill({ color: 0x679bc4 }).stroke({ width: 1.3, color: INK_HEX });
      g.circle(0, 3, 8).fill({ color: 0x679bc4 });
      g.ellipse(-2.8, 1, 2, 3.2).fill({ color: 0xd6e8f7, alpha: 0.55 });
      break;
    }
  }
  return g;
};

const buildEmoteBadge = (emote: VillageEmote): Container => {
  const badge = new Container();
  const frame = new Graphics()
    .roundRect(-28, -52, 56, 48, 11)
    .fill({ color: 0x11131b, alpha: 0.95 })
    .roundRect(-28, -52, 56, 48, 11)
    .stroke({ width: 1.8, color: ANTIQUE_GOLD, alpha: 0.85 })
    .poly([-5.5, -4.5, 5.5, -4.5, 0, 4])
    .fill({ color: 0x11131b, alpha: 0.95 })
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
const EMOTE_BASE_Y = -82;

const truncateName = (name: string): string => (name.length > 13 ? `${name.slice(0, 12)}…` : name);

export const createRiggedAvatar = (playerId: string, name: string): VillageAvatarHandle => {
  const h = hashString(playerId);
  const palette = PALETTES[h % PALETTES.length] ?? PALETTES[0];
  const hoodKind = HOOD_KINDS[(h >>> 4) % HOOD_KINDS.length] ?? "floppy";
  const carriesLantern = (h % 3) === 0; // Only some villagers carry a dim low lantern (natural variety like Turn 2!)

  const root = new Container();

  // 1. Directional long firelight shadow stretching outward from central bonfire!
  const castShadow = new Graphics()
    .ellipse(19, 0, 26, 7.5)
    .fill({ color: 0x07090f, alpha: 0.44 });
  const baseShadow = new Graphics()
    .ellipse(0, 2, 18, 7)
    .fill({ color: 0x07090f, alpha: 0.56 });

  // 2. Subtle bronze local-player ground ring
  const localHalo = new Graphics()
    .ellipse(0, 2, 24, 9.5)
    .fill({ color: ANTIQUE_GOLD, alpha: 0.08 })
    .ellipse(0, 2, 24, 9.5)
    .stroke({ width: 1.6, color: ANTIQUE_GOLD, alpha: 0.62 });
  localHalo.visible = false;

  // 3. Clean muted-sage Ready ground ring (matching Turn 2!)
  const readyGroup = new Container();
  readyGroup.visible = false;
  const readyRing = new Graphics()
    .ellipse(0, 2, 27, 11)
    .fill({ color: HAUNTED_SAGE, alpha: 0.1 })
    .ellipse(0, 2, 27, 11)
    .stroke({ width: 1.8, color: HAUNTED_SAGE, alpha: 0.8 });
  readyGroup.addChild(readyRing);

  // 4. Subtle dust trail layer
  const dustLayer = new Container();
  const dustPuffs: DustPuff[] = [];

  // 5. Simple 4-Piece 2D-Riggable Eerie-Goofy Character!
  const body = new Container();

  // Piece 4: Two stubby dark boots
  const footLeft = new Graphics()
    .ellipse(0, 0, 5.2, 3)
    .fill({ color: 0x1a1921 })
    .ellipse(0, 0, 5.2, 3)
    .stroke({ width: 1.8, color: INK_HEX });
  const footRight = new Graphics()
    .ellipse(0, 0, 5.2, 3)
    .fill({ color: 0x1a1921 })
    .ellipse(0, 0, 5.2, 3)
    .stroke({ width: 1.8, color: INK_HEX });
  footLeft.position.set(-5.8, -1);
  footRight.position.set(5.8, -1);

  // Piece 2 + 3: Flared bell cloak + hunched shoulder mantle
  const cloakSprite = new Sprite(getCloakTexture(palette));
  cloakSprite.anchor.set(0.5, 0.88);
  cloakSprite.width = 68;
  cloakSprite.height = 66;
  cloakSprite.position.set(0, -1);

  // Piece 1: Oversized slightly crooked pointed hood with hollow pitch-black void face
  const headGroup = new Container();
  headGroup.position.set(0, -40);

  const headSprite = new Sprite(getHoodTexture(palette, hoodKind));
  headSprite.anchor.set(0.5, 0.64);
  headSprite.width = 78;
  headSprite.height = 76;
  headGroup.addChild(headSprite);

  // Small dim wrought-iron lantern held low by a tiny mitten-stub (on lantern-carrying villagers or awake at night!)
  const lanternPivot = new Container();
  lanternPivot.position.set(17, -14);
  const lanternGlow = new Graphics()
    .circle(0, 7, 12)
    .fill({ color: 0xe69c40, alpha: 0.2 })
    .circle(0, 7, 6)
    .fill({ color: 0xf7c970, alpha: 0.3 });
  lanternGlow.blendMode = "add";
  const lanternBody = new Graphics()
    .circle(-2, 0, 3)
    .fill({ color: 0x1c1a22 })
    .stroke({ width: 1.4, color: INK_HEX })
    .moveTo(0, 0)
    .lineTo(0, 3.5)
    .stroke({ width: 1.5, color: INK_HEX })
    .roundRect(-3.4, 3.5, 6.8, 8, 1.6)
    .fill({ color: 0xebb659 })
    .roundRect(-3.4, 3.5, 6.8, 8, 1.6)
    .stroke({ width: 1.6, color: INK_HEX })
    .poly([-4.4, 4, 0, 1, 4.4, 4])
    .fill({ color: 0x26242e })
    .stroke({ width: 1.3, color: INK_HEX });
  lanternPivot.addChild(lanternGlow, lanternBody);
  lanternPivot.visible = carriesLantern;

  body.addChild(footLeft, footRight, cloakSprite, headGroup, lanternPivot);

  // 6. Small tarnished gold Host Crown sitting slightly askew on top of the hood (like Saif in Turn 2!)
  const crown = new Graphics()
    .poly([-7.5, 0, -9, -9, -3.5, -4.5, 0, -11.5, 3.5, -4.5, 9, -9, 7.5, 0])
    .fill({ color: ANTIQUE_GOLD })
    .poly([-7.5, 0, -9, -9, -3.5, -4.5, 0, -11.5, 3.5, -4.5, 9, -9, 7.5, 0])
    .stroke({ width: 1.8, color: INK_HEX })
    .roundRect(-7.5, -2.2, 15, 3.2, 1)
    .fill({ color: 0x947236 })
    .stroke({ width: 1.2, color: INK_HEX });
  crown.rotation = -0.09; // slightly goofy-askew charm!
  crown.position.set(1, hoodKind === "witchtip" || hoodKind === "widebrim" ? -74 : -63);
  crown.visible = false;

  // 7. Crisp Dark Rounded Nameplate Pill with Muted-Sage Checkmark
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
  nameplate.position.set(0, 19);

  // 8. Emote Speech Bubble Layer
  const emoteLayer = new Container();
  emoteLayer.visible = false;
  emoteLayer.position.set(0, EMOTE_BASE_Y);

  // 9. Sleep indicator (for Night phase)
  const sleepText = new Text({
    text: "zZz",
    style: { fontFamily: UI_FONT, fontSize: 10.5, fill: 0x90aecf, fontWeight: "700", padding: 3 },
  });
  sleepText.anchor.set(0.5);
  sleepText.position.set(16, -52);
  sleepText.visible = false;

  // 10. Role Reveal Badge (for Results phase)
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
  let tiltCooldown = 1.8 + (h % 22) * 0.22;
  let tiltProgress = 0;
  let tiltDir = (h % 2 === 0 ? 1 : -1);
  let dustTimer = 0;
  let cachedName = name;

  const redrawNameplate = (): void => {
    nameText.text = truncateName(cachedName);
    const padLeft = ready ? 23 : 13;
    const padRight = 14;
    const w = Math.ceil(nameText.width) + padLeft + padRight;
    const hPx = 21;
    const borderColor = ready ? HAUNTED_SAGE : isLocal ? ANTIQUE_GOLD : 0x4c5464;
    const borderAlpha = ready ? 0.9 : isLocal ? 0.78 : 0.65;

    plateBg
      .clear()
      .roundRect(-w / 2, -hPx / 2, w, hPx, 10.5)
      .fill({ color: 0x0f121a, alpha: 0.9 })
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
    localHalo.visible = status.isLocal && !status.isReady;
    crown.visible = status.isHost;
    root.alpha = status.isConnected ? 1 : 0.45;
    redrawNameplate();
  };

  const setSleeping = (value: boolean): void => {
    sleeping = value;
    sleepText.visible = value;
    lanternPivot.visible = carriesLantern && !value;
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
      .fill({ color: 0x10131c, alpha: 0.94 })
      .roundRect(-w / 2, -9, w, 18, 9)
      .stroke({ width: 1.5, color, alpha: 0.9 });
    roleBadge.visible = true;
  };

  const setPose = (facing: VillageFacing, moving: boolean, elapsedSec: number): void => {
    currentFacing = facing;
    isMoving = moving;
    const dir = facing === "left" ? -1 : 1;
    body.scale.x = dir;

    // Long dramatic firelight shadow pointing away from the central bonfire (600, 428)
    const dxFire = root.x - 600;
    const dyFire = root.y - 428;
    const distFire = Math.hypot(dxFire, dyFire);
    if (distFire > 10) {
      castShadow.rotation = Math.atan2(dyFire, dxFire);
      castShadow.scale.set(0.82 + Math.min(0.65, distFire / 420), 1);
      castShadow.alpha = Math.max(0.2, 0.48 - distFire / 900);
    }

    if (sleeping) {
      const slowBreath = Math.sin(elapsedSec * 1.5);
      body.scale.y = 0.88 + slowBreath * 0.018;
      body.y = 2;
      body.rotation = 0;
      return;
    }

    if (moving) {
      // Snappy eerie-goofy stealthy waddle-prowl (4-piece 2D rig!)
      const cycle = elapsedSec * 13.0;
      const step = Math.sin(cycle);
      const lift = Math.abs(step);
      body.y = -lift * 3.4;
      body.rotation = 0.05 + step * 0.055;
      body.scale.y = 0.98 + (lift - 0.5) * 0.05;
      headGroup.y = -39 - lift * 1.1;
      headGroup.rotation = 0.04 - step * 0.04;
      footRight.x = 5.5 + Math.cos(cycle) * 4.6;
      footRight.y = -1 - Math.max(0, step) * 3.6;
      footLeft.x = -5.5 - Math.cos(cycle) * 4.6;
      footLeft.y = -1 - Math.max(0, -step) * 3.6;
      lanternPivot.rotation = -0.14 + Math.sin(cycle - 0.6) * 0.22;
      baseShadow.scale.set(1 - lift * 0.1, 1 - lift * 0.08);
    } else {
      // Guarded, hunched eerie-goofy idle (subtle lean & breathing)
      const breath = Math.sin(elapsedSec * 2.0 + (h % 10));
      body.y = 0;
      body.rotation = 0.02 + Math.sin(elapsedSec * 0.9 + (h % 7)) * 0.015;
      body.scale.y = 1 + breath * 0.02;
      headGroup.y = -40 + breath * 0.55;
      footLeft.position.set(-5.8, -1);
      footRight.position.set(5.8, -1);
      lanternPivot.rotation = Math.sin(elapsedSec * 1.7 + (h % 7)) * 0.06;
      baseShadow.scale.set(1, 1);
    }

    crown.y = (hoodKind === "witchtip" || hoodKind === "widebrim" ? -74 : -63) + body.y * 0.85;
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
    // 1. Suspicious crooked hood-tilt / eerie side-glance in idle!
    if (!sleeping && !isMoving) {
      tiltCooldown -= deltaSec;
      if (tiltCooldown <= 0) {
        tiltProgress += deltaSec / 0.85;
        if (tiltProgress >= 1) {
          tiltProgress = 0;
          tiltDir = -tiltDir;
          tiltCooldown = 2.8 + ((hashString(`${playerId}:${Math.floor(elapsedSec)}`) % 35) / 10);
          headGroup.rotation = 0;
        } else {
          headGroup.rotation = tiltDir * Math.sin(tiltProgress * Math.PI) * 0.095;
        }
      }
    }

    // 2. Subtle damp footstep dust puffs
    if (isMoving && !sleeping) {
      dustTimer -= deltaSec;
      if (dustTimer <= 0) {
        dustTimer = 0.19;
        const puff = new Graphics().circle(0, 0, 2.8).fill({ color: 0x8ea0b5, alpha: 0.3 });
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

    if (ready && !sleeping) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 2.5);
      readyRing.alpha = 0.54 + pulse * 0.32;
      readyRing.scale.set(1 + pulse * 0.04);
    }

    if (isLocal) {
      localHalo.alpha = 0.58 + 0.2 * Math.sin(elapsedSec * 2.3);
    }

    if (carriesLantern) {
      const flicker =
        0.8 + 0.14 * Math.sin(elapsedSec * 9.5 + (h % 5)) + 0.08 * Math.sin(elapsedSec * 19.3);
      lanternGlow.alpha = flicker;
      lanternGlow.scale.set(0.92 + flicker * 0.12);
    }

    if (sleeping) {
      const zPulse = (elapsedSec * 0.65) % 1;
      sleepText.position.set(16 + Math.sin(elapsedSec * 2) * 2.2, -48 - zPulse * 10);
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
