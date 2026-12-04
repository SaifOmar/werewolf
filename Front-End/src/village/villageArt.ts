import { Container, Graphics, Text } from "pixi.js";
import { VILLAGE_WORLD, type VillageEmote, type VillageFacing } from "@werewolf/shared";
import type {
  VillageAvatarHandle,
  VillageAvatarStatus,
  VillageEnvironmentHandle,
  VillageMode,
  WalkTargetMarkerHandle,
} from "./types";

const GOLD = 0xc9a84c;
const CRIMSON = 0x8b3a3a;
const CHARCOAL = 0x0a0a0a;
const PARCHMENT = 0xe8dcc8;
const EMERALD = 0x3ddc84;
const FONT = "Cinzel, Georgia, serif";

const CX = VILLAGE_WORLD.CENTER_X;
const CY = VILLAGE_WORLD.CENTER_Y;
const RX = VILLAGE_WORLD.WALK_RADIUS_X;
const RY = VILLAGE_WORLD.WALK_RADIUS_Y;

const CLOAK_COLORS = [
  0x9b2d3a, 0x2f6b45, 0x2c4f9e, 0x6a3a7c, 0xb58a2c, 0x23737a,
  0x6e1f2f, 0x4a5d82, 0x8a5a2b, 0x6f8a63, 0x3a3a85, 0xa4492a,
] as const;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const shade = (color: number, factor: number): number => {
  const r = Math.round(Math.min(255, ((color >> 16) & 255) * factor));
  const g = Math.round(Math.min(255, ((color >> 8) & 255) * factor));
  const b = Math.round(Math.min(255, (color & 255) * factor));
  return (r << 16) | (g << 8) | b;
};

const hashString = (value: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

const createRandom = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

const drawFlame = (g: Graphics, w: number, h: number, color: number): Graphics =>
  g
    .moveTo(-w, 0)
    .quadraticCurveTo(-w * 1.15, -h * 0.55, 0, -h)
    .quadraticCurveTo(w * 1.15, -h * 0.55, w, 0)
    .quadraticCurveTo(0, w * 0.6, -w, 0)
    .fill({ color });

const buildGround = (): Container => {
  const layer = new Container();
  const random = createRandom(1337);
  const ground = new Graphics().rect(0, 0, VILLAGE_WORLD.WIDTH, VILLAGE_WORLD.HEIGHT).fill({ color: 0x07090f });
  for (let i = 0; i < 220; i += 1) {
    ground
      .circle(random() * VILLAGE_WORLD.WIDTH, random() * VILLAGE_WORLD.HEIGHT, 1 + random() * 2.5)
      .fill({ color: 0x141a24, alpha: 0.5 });
  }
  layer.addChild(ground);

  const paths = new Graphics();
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const ax = Math.cos(angle);
    const ay = Math.sin(angle);
    const nx = -ay;
    const ny = ax;
    const inner = 0.8;
    const outer = 1.25;
    const w0 = 22;
    const w1 = 12;
    paths
      .poly([
        CX + ax * RX * inner + nx * w0, CY + ay * RY * inner + ny * w0 * 0.7,
        CX + ax * RX * outer + nx * w1, CY + ay * RY * outer + ny * w1 * 0.7,
        CX + ax * RX * outer - nx * w1, CY + ay * RY * outer - ny * w1 * 0.7,
        CX + ax * RX * inner - nx * w0, CY + ay * RY * inner - ny * w0 * 0.7,
      ])
      .fill({ color: 0x2a2018, alpha: 0.75 });
  }
  layer.addChild(paths);

  const clearing = new Graphics()
    .ellipse(CX, CY, RX + 70, RY + 60)
    .fill({ color: 0x120f12, alpha: 0.7 })
    .ellipse(CX, CY, RX + 30, RY + 28)
    .fill({ color: 0x1d1814 })
    .ellipse(CX, CY, RX, RY)
    .fill({ color: 0x2a2119 })
    .ellipse(CX, CY, RX * 0.7, RY * 0.7)
    .fill({ color: 0x31271d, alpha: 0.8 });
  layer.addChild(clearing);

  const stones = new Graphics();
  for (let i = 0; i < 260; i += 1) {
    const angle = random() * Math.PI * 2;
    const dist = Math.sqrt(random());
    const x = CX + Math.cos(angle) * RX * dist * 0.97;
    const y = CY + Math.sin(angle) * RY * dist * 0.97;
    const tone = random() > 0.5 ? 0x3b3025 : 0x1f1812;
    stones
      .ellipse(x, y, 5 + random() * 6, 3 + random() * 3)
      .fill({ color: tone, alpha: 0.65 })
      .ellipse(x - 1, y - 1, 3, 1.5)
      .fill({ color: 0x4a3d2e, alpha: 0.25 });
  }
  layer.addChild(stones);

  const rim = new Graphics()
    .ellipse(CX, CY, RX, RY)
    .stroke({ width: 3, color: 0x0d0a08, alpha: 0.8 })
    .ellipse(CX, CY, RX + 4, RY + 4)
    .stroke({ width: 1, color: GOLD, alpha: 0.12 });
  layer.addChild(rim);
  return layer;
};

const buildRitualCircle = (): { root: Container; glow: Graphics } => {
  const root = new Container();
  const base = new Graphics();
  const radii = [150, 118, 96];
  radii.forEach((r, i) => {
    base.ellipse(CX, CY + 6, r * 1.45, r * 0.95).stroke({ width: i === 0 ? 3 : 1.5, color: 0x5a4c36, alpha: 0.75 });
  });
  for (let i = 0; i < 24; i += 1) {
    const angle = (i / 24) * Math.PI * 2;
    const x = CX + Math.cos(angle) * 150 * 1.45;
    const y = CY + 6 + Math.sin(angle) * 150 * 0.95;
    const major = i % 3 === 0;
    base.ellipse(x, y, major ? 5 : 3, major ? 3 : 2).fill({ color: major ? 0x7a6846 : 0x4a3f2d, alpha: 0.85 });
  }
  const glow = new Graphics();
  radii.forEach((r, i) => {
    glow.ellipse(CX, CY + 6, r * 1.45, r * 0.95).stroke({ width: i === 0 ? 4 : 2, color: GOLD, alpha: 0.9 });
  });
  for (let i = 0; i < 24; i += 3) {
    const angle = (i / 24) * Math.PI * 2;
    glow
      .circle(CX + Math.cos(angle) * 150 * 1.45, CY + 6 + Math.sin(angle) * 150 * 0.95, 4)
      .fill({ color: GOLD, alpha: 0.9 });
  }
  glow.blendMode = "add";
  root.addChild(base, glow);
  return { root, glow };
};

const buildPine = (x: number, y: number, scale: number, tone: number): Graphics => {
  const g = new Graphics()
    .ellipse(0, 2, 16, 5)
    .fill({ color: 0x000000, alpha: 0.35 })
    .rect(-3, -10, 6, 12)
    .fill({ color: 0x1a110b });
  for (let i = 0; i < 4; i += 1) {
    const w = 24 - i * 4;
    const baseY = -8 - i * 16;
    g.poly([-w, baseY, 0, baseY - 28, w, baseY]).fill({ color: shade(tone, 1 + i * 0.18) });
  }
  g.position.set(x, y);
  g.scale.set(scale);
  return g;
};

const buildTrees = (): Container => {
  const layer = new Container();
  const random = createRandom(777);
  const trees: Graphics[] = [];
  for (let i = 0; i < 42; i += 1) {
    const angle = (i / 42) * Math.PI * 2 + random() * 0.1;
    const radial = 1 + random() * 0.08;
    const x = CX + Math.cos(angle) * 585 * radial;
    const y = CY + Math.sin(angle) * 405 * radial;
    trees.push(buildPine(x, y, 0.9 + random() * 0.7, random() > 0.5 ? 0x0b2018 : 0x0c1a1c));
  }
  for (let i = 0; i < 4; i += 1) {
    const x = i % 2 === 0 ? 40 + random() * 40 : VILLAGE_WORLD.WIDTH - 40 - random() * 40;
    const y = i < 2 ? 60 + random() * 40 : VILLAGE_WORLD.HEIGHT - 20 - random() * 30;
    trees.push(buildPine(x, y, 1.3 + random() * 0.4, 0x081712));
  }
  trees.sort((a, b) => a.y - b.y).forEach((tree) => layer.addChild(tree));
  return layer;
};

const buildCottage = (x: number, y: number, scale: number, seed: number, windows: Graphics[]): Container => {
  const random = createRandom(seed);
  const c = new Container();
  const wall = random() > 0.5 ? 0x2a1c14 : 0x231a17;
  const roof = random() > 0.5 ? 0x1a1217 : 0x24141a;
  c.addChild(new Graphics().ellipse(0, 4, 52, 12).fill({ color: 0x000000, alpha: 0.4 }));
  c.addChild(
    new Graphics()
      .rect(36, -84, 12, 34)
      .fill({ color: 0x1b1412 })
      .rect(34, -88, 16, 6)
      .fill({ color: 0x2b201b })
      .rect(-42, -44, 84, 46)
      .fill({ color: wall })
      .rect(-42, -44, 84, 4)
      .fill({ color: shade(wall, 1.5) })
      .rect(-42, -22, 84, 2)
      .fill({ color: shade(wall, 0.7) })
      .rect(-14, -2, 28, 4)
      .fill({ color: 0x120c0a })
      .poly([-52, -40, 0, -92, 52, -40])
      .fill({ color: roof })
      .poly([-52, -40, 0, -92, 0, -40])
      .fill({ color: shade(roof, 1.35) })
      .poly([-52, -40, 52, -40, 52, -35, -52, -35])
      .fill({ color: 0x0c0709 })
      .roundRect(-8, -26, 16, 28, 3)
      .fill({ color: 0x120a08 })
      .circle(4, -12, 1.2)
      .fill({ color: GOLD })
  );
  [-30, 30].forEach((wx) => {
    const win = new Graphics()
      .roundRect(wx - 7, -34, 14, 14, 2)
      .fill({ color: 0xffb347 })
      .rect(wx - 0.6, -34, 1.2, 14)
      .fill({ color: 0x2a1a10 })
      .rect(wx - 7, -27.6, 14, 1.2)
      .fill({ color: 0x2a1a10 });
    win.alpha = 0.85;
    windows.push(win);
    c.addChild(
      new Graphics().roundRect(wx - 9, -36, 18, 18, 2).fill({ color: 0x0f0a08 }),
      win
    );
  });
  c.position.set(x, y);
  c.scale.set(scale);
  return c;
};

const buildCottages = (windows: Graphics[]): Container => {
  const layer = new Container();
  const items: Container[] = [];
  for (let i = 0; i < 8; i += 1) {
    const angle = ((i + 0.5) / 8) * Math.PI * 2;
    const x = CX + Math.cos(angle) * 515;
    const y = CY + Math.sin(angle) * 345 + 24;
    items.push(buildCottage(x, y, 0.95 + (i % 3) * 0.06, 91 + i * 17, windows));
  }
  items.sort((a, b) => a.y - b.y).forEach((item) => layer.addChild(item));
  return layer;
};

const buildTable = (): Container => {
  const c = new Container();
  const g = new Graphics()
    .ellipse(0, 12, 34, 7)
    .fill({ color: 0x000000, alpha: 0.4 })
    .roundRect(-28, -2, 6, 12, 1)
    .fill({ color: 0x1a110b })
    .roundRect(22, -2, 6, 12, 1)
    .fill({ color: 0x1a110b })
    .roundRect(-32, -16, 64, 20, 5)
    .fill({ color: 0x3b271a })
    .roundRect(-32, -16, 64, 5, 3)
    .fill({ color: 0x5a3d28 })
    .roundRect(-32, -16, 64, 20, 5)
    .stroke({ width: 1.5, color: 0x120a07 });
  c.addChild(g);
  [-18, 0, 18].forEach((cardX, i) => {
    const card = new Graphics()
      .roundRect(-6, -7, 12, 16, 2)
      .fill({ color: 0x2a1218 })
      .roundRect(-6, -7, 12, 16, 2)
      .stroke({ width: 1, color: GOLD, alpha: 0.9 })
      .poly([0, -3, 3, 1, 0, 5, -3, 1])
      .fill({ color: GOLD, alpha: 0.85 });
    card.position.set(cardX, -6 + (i === 1 ? -1 : 1));
    card.rotation = (i - 1) * 0.12;
    c.addChild(card);
  });
  return c;
};

interface Fire {
  root: Container;
  glows: Graphics[];
  flames: Graphics[];
  embers: { g: Graphics; phase: number; speed: number; drift: number }[];
}

const buildFire = (): Fire => {
  const root = new Container();
  root.position.set(CX, CY + 8);

  const glows: Graphics[] = [];
  [
    { r: 150, color: 0xff7a1f, alpha: 0.07 },
    { r: 105, color: 0xff9a30, alpha: 0.1 },
    { r: 66, color: 0xffb347, alpha: 0.14 },
    { r: 34, color: 0xffd36b, alpha: 0.2 },
  ].forEach(({ r, color, alpha }) => {
    const g = new Graphics().ellipse(0, 0, r * 1.25, r * 0.85).fill({ color, alpha });
    g.blendMode = "add";
    glows.push(g);
    root.addChild(g);
  });

  const ring = new Graphics().ellipse(0, 6, 34, 15).fill({ color: 0x000000, alpha: 0.4 });
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2;
    const x = Math.cos(angle) * 28;
    const y = 4 + Math.sin(angle) * 11;
    ring
      .ellipse(x, y, 8, 6)
      .fill({ color: i % 2 === 0 ? 0x4a4440 : 0x38332f })
      .ellipse(x - 1, y - 2, 5, 2.5)
      .fill({ color: 0x6a625a, alpha: 0.6 });
  }
  root.addChild(ring);

  const logs = new Graphics()
    .roundRect(-22, -2, 44, 8, 4)
    .fill({ color: 0x20140c })
    .roundRect(-22, 3, 44, 3, 1)
    .fill({ color: 0x0c0705 });
  logs.rotation = 0.35;
  const logs2 = new Graphics()
    .roundRect(-22, -2, 44, 8, 4)
    .fill({ color: 0x2a1b10 })
    .circle(-20, 2, 2)
    .fill({ color: 0xff5a1f, alpha: 0.8 });
  logs2.rotation = -0.35;
  root.addChild(logs, logs2);

  const flames = [
    drawFlame(new Graphics(), 22, 52, CRIMSON),
    drawFlame(new Graphics(), 17, 42, 0xff7a1f),
    drawFlame(new Graphics(), 12, 32, 0xffb347),
    drawFlame(new Graphics(), 6, 20, 0xffe9a0),
  ];
  flames.forEach((f) => {
    f.y = 2;
    root.addChild(f);
  });

  const random = createRandom(4242);
  const embers = Array.from({ length: 12 }, () => {
    const g = new Graphics().circle(0, 0, 1.4 + random() * 1.1).fill({ color: 0xffc15a });
    g.blendMode = "add";
    root.addChild(g);
    return { g, phase: random(), speed: 0.18 + random() * 0.16, drift: (random() - 0.5) * 50 };
  });

  return { root, glows, flames, embers };
};

export const createVillageEnvironment = (): VillageEnvironmentHandle => {
  const root = new Container();
  const windows: Graphics[] = [];
  const ritual = buildRitualCircle();
  const fire = buildFire();
  const table = buildTable();
  table.position.set(CX, CY - 58);

  const night = new Graphics().rect(0, 0, VILLAGE_WORLD.WIDTH, VILLAGE_WORLD.HEIGHT).fill({ color: 0x050a1e });
  const dawn = new Graphics().rect(0, 0, VILLAGE_WORLD.WIDTH, VILLAGE_WORLD.HEIGHT).fill({ color: 0xffa860 });
  dawn.blendMode = "add";
  const vignette = new Graphics();
  for (let i = 0; i < 7; i += 1) {
    vignette
      .ellipse(CX, CY, 720 + i * 55, 520 + i * 40)
      .stroke({ width: 90, color: CHARCOAL, alpha: 0.14 });
  }

  root.addChild(
    buildGround(),
    ritual.root,
    buildTrees(),
    buildCottages(windows),
    table,
    fire.root,
    night,
    dawn,
    vignette
  );

  let mood = 0;
  let lastElapsed = 0;

  const update = (elapsedSec: number, mode: VillageMode): void => {
    const delta = Math.max(0, Math.min(0.1, elapsedSec - lastElapsed));
    lastElapsed = elapsedSec;
    const targetMood = mode === "discussion" || mode === "results" ? 1 : mode === "night" ? -1 : 0;
    mood = lerp(mood, targetMood, 1 - Math.exp(-delta * 2.2));
    const dayT = Math.max(0, mood);
    const nightT = Math.max(0, -mood);

    const flicker =
      0.5 + 0.25 * Math.sin(elapsedSec * 9.1) + 0.15 * Math.sin(elapsedSec * 14.7 + 1.3) + 0.1 * Math.sin(elapsedSec * 23.3);

    night.alpha = lerp(0.42, 0.04, dayT) + nightT * 0.34;
    dawn.alpha = lerp(0, 0.1, dayT);
    vignette.alpha = lerp(1, 0.55, dayT);
    ritual.glow.alpha = lerp(0.35 + 0.2 * Math.sin(elapsedSec * 1.6), 0.08, Math.max(dayT, nightT));

    fire.glows.forEach((g, i) => {
      g.alpha = (0.75 + flicker * 0.5) * lerp(1, 0.8, dayT) * lerp(1, 0.45, nightT);
      g.scale.set(1 + 0.03 * Math.sin(elapsedSec * (3 + i) + i));
    });
    fire.flames.forEach((f, i) => {
      const wobble = Math.sin(elapsedSec * (7 + i * 2.3) + i * 1.7);
      const scaleMod = lerp(1, 0.7, nightT);
      f.scale.set((1 + 0.06 * wobble) * scaleMod, (1 + 0.12 * Math.sin(elapsedSec * (9 + i * 3) + i)) * scaleMod);
      f.skew.x = 0.07 * Math.sin(elapsedSec * (5 + i) + i * 2);
    });
    fire.embers.forEach((e) => {
      const t = (elapsedSec * e.speed + e.phase) % 1;
      e.g.position.set(Math.sin(t * 6 + e.phase * 10) * 8 + e.drift * t, -10 - t * 120);
      e.g.alpha = Math.sin(t * Math.PI) * lerp(0.9, 0.35, nightT);
      e.g.scale.set(1 - t * 0.6);
    });
    windows.forEach((w, i) => {
      w.alpha = (0.7 + 0.25 * Math.sin(elapsedSec * (2.1 + (i % 4) * 0.7) + i * 1.9) * flicker + 0.08 * dayT) * lerp(1, 0.22, nightT);
    });
  };

  return { root, update };
};

const drawEmoteIcon = (emote: VillageEmote): Graphics => {
  const g = new Graphics();
  switch (emote) {
    case "wave": {
      g.roundRect(-7, -2, 14, 11, 4).fill({ color: PARCHMENT });
      [-6, -2, 2, 6].forEach((fx, i) => {
        g.roundRect(fx - 1.6, -12 + Math.abs(i - 1.5) * 1.8, 3.2, 12, 1.6).fill({ color: PARCHMENT });
      });
      g.roundRect(-12, 1, 6, 3.4, 1.7).fill({ color: PARCHMENT });
      break;
    }
    case "sus": {
      g.ellipse(0, 0, 11, 6.5).fill({ color: PARCHMENT });
      g.circle(1, 0, 4).fill({ color: CRIMSON });
      g.circle(2, -1, 1.4).fill({ color: CHARCOAL });
      g.poly([-12, -9, 11, -6, 11, -4, -12, -7]).fill({ color: GOLD });
      break;
    }
    case "howl": {
      g.circle(0, 0, 9).fill({ color: GOLD });
      g.circle(5, -3, 8).fill({ color: 0x140b0d });
      g.circle(9, -9, 1.2).fill({ color: PARCHMENT });
      g.circle(-8, -8, 1).fill({ color: PARCHMENT });
      break;
    }
    case "point": {
      g.roundRect(-12, -3, 16, 6, 2).fill({ color: PARCHMENT });
      g.poly([2, -9, 13, 0, 2, 9]).fill({ color: GOLD });
      break;
    }
    case "alert": {
      g.poly([0, -12, 12, 9, -12, 9]).fill({ color: CRIMSON });
      g.roundRect(-1.5, -5, 3, 8, 1.5).fill({ color: PARCHMENT });
      g.circle(0, 6, 1.7).fill({ color: PARCHMENT });
      break;
    }
    case "sweat": {
      g.poly([0, -12, 8, 2, -8, 2]).fill({ color: 0x6fb8e8 });
      g.circle(0, 3, 8).fill({ color: 0x6fb8e8 });
      g.ellipse(-3, 1, 2, 3.4).fill({ color: 0xffffff, alpha: 0.6 });
      break;
    }
  }
  return g;
};

const EMOTE_LABELS: Record<VillageEmote, string> = {
  wave: "Hail",
  sus: "Sus",
  howl: "Howl",
  point: "You!",
  alert: "Alert",
  sweat: "Uh-oh",
};

const EMOTE_DURATION = 2.6;
const EMOTE_BASE_Y = -62;

const buildEmoteBadge = (emote: VillageEmote): Container => {
  const badge = new Container();
  const frame = new Graphics()
    .roundRect(-26, -48, 52, 46, 9)
    .fill({ color: 0x120a0c, alpha: 0.94 })
    .roundRect(-26, -48, 52, 46, 9)
    .stroke({ width: 1.5, color: GOLD })
    .roundRect(-23, -45, 46, 40, 7)
    .stroke({ width: 1, color: GOLD, alpha: 0.3 })
    .poly([-5, -3, 5, -3, 0, 5])
    .fill({ color: 0x120a0c, alpha: 0.94 })
    .moveTo(-5, -2)
    .lineTo(0, 5)
    .lineTo(5, -2)
    .stroke({ width: 1.5, color: GOLD });
  const icon = drawEmoteIcon(emote);
  icon.position.set(0, -30);
  const label = new Text({
    text: EMOTE_LABELS[emote],
    style: { fontFamily: FONT, fontSize: 9, fill: PARCHMENT, fontWeight: "700", letterSpacing: 0.5 },
  });
  label.anchor.set(0.5, 1);
  label.position.set(0, -7);
  badge.addChild(frame, icon, label);
  return badge;
};

const truncateName = (name: string): string => (name.length > 12 ? `${name.slice(0, 11)}…` : name);

export const createVillageAvatar = (playerId: string, name: string): VillageAvatarHandle => {
  const cloak = CLOAK_COLORS[hashString(playerId) % CLOAK_COLORS.length] ?? CLOAK_COLORS[0];
  const cloakDark = shade(cloak, 0.6);
  const cloakLight = shade(cloak, 1.35);

  const root = new Container();
  const shadow = new Graphics().ellipse(0, 0, 13, 5).fill({ color: 0x000000, alpha: 0.4 });

  const localHalo = new Graphics()
    .ellipse(0, 0, 18, 7.5)
    .fill({ color: GOLD, alpha: 0.12 })
    .ellipse(0, 0, 18, 7.5)
    .stroke({ width: 1.5, color: GOLD, alpha: 0.7 });
  localHalo.visible = false;

  const readyRing = new Graphics().ellipse(0, 0, 20, 8).stroke({ width: 2, color: EMERALD });
  readyRing.visible = false;

  const body = new Container();
  const feet = new Graphics().ellipse(0, 0, 3.4, 2).fill({ color: 0x1a110b });
  const feetLeft = new Graphics().ellipse(0, 0, 3.4, 2).fill({ color: 0x1a110b });
  feetLeft.position.set(-4.5, -1);
  feet.position.set(4.5, -1);

  const cloakShape = new Graphics()
    .moveTo(-12, -2)
    .quadraticCurveTo(-11, -16, -7, -22)
    .lineTo(7, -22)
    .quadraticCurveTo(11, -16, 12, -2)
    .quadraticCurveTo(0, 3, -12, -2)
    .fill({ color: cloak })
    .moveTo(-3, -22)
    .quadraticCurveTo(-8, -12, -11, -2)
    .quadraticCurveTo(-4, 1, -2, -2)
    .quadraticCurveTo(-4, -12, 1, -22)
    .fill({ color: cloakDark, alpha: 0.55 })
    .moveTo(-12, -2)
    .quadraticCurveTo(0, 3, 12, -2)
    .stroke({ width: 1.6, color: cloakLight })
    .moveTo(0, -14)
    .lineTo(0, -1)
    .stroke({ width: 1, color: cloakLight, alpha: 0.6 });

  const hood = new Graphics()
    .circle(0, -23, 10.5)
    .fill({ color: cloak })
    .circle(0, -23, 10.5)
    .stroke({ width: 1.4, color: cloakLight })
    .poly([-5, -33, 0, -37, 5, -33, 0, -30])
    .fill({ color: cloakDark })
    .ellipse(0.5, -22, 7, 6)
    .fill({ color: 0x0a0610 });

  const eyes = new Container();
  const eyeGlow = new Graphics()
    .circle(-2.7, -22, 2.6)
    .fill({ color: GOLD, alpha: 0.25 })
    .circle(2.7, -22, 2.6)
    .fill({ color: GOLD, alpha: 0.25 })
    .ellipse(-2.7, -22, 1.5, 1.9)
    .fill({ color: 0xfff2c0 })
    .ellipse(2.7, -22, 1.5, 1.9)
    .fill({ color: 0xfff2c0 })
    .circle(-2.4, -22.4, 0.6)
    .fill({ color: CHARCOAL })
    .circle(3, -22.4, 0.6)
    .fill({ color: CHARCOAL });
  eyes.addChild(eyeGlow);

  const lantern = new Container();
  const lanternGlow = new Graphics().circle(0, 0, 6).fill({ color: 0xffb347, alpha: 0.28 });
  lanternGlow.blendMode = "add";
  const lanternCore = new Graphics()
    .moveTo(0, -4)
    .lineTo(0, -1)
    .stroke({ width: 1, color: 0x20140c })
    .roundRect(-2, -1, 4, 5, 1)
    .fill({ color: 0xffd36b });
  lantern.addChild(lanternGlow, lanternCore);
  lantern.position.set(12, -9);

  body.addChild(feetLeft, feet, cloakShape, hood, eyes, lantern);

  const crown = new Graphics()
    .poly([-6, 0, -7, -8, -3, -4, 0, -10, 3, -4, 7, -8, 6, 0])
    .fill({ color: GOLD })
    .rect(-6, -1.5, 12, 2.5)
    .fill({ color: shade(GOLD, 0.75) })
    .circle(0, -5.5, 1)
    .fill({ color: CRIMSON });
  crown.position.set(0, -40);
  crown.visible = false;

  const nameplate = new Container();
  const plateBg = new Graphics();
  const nameText = new Text({
    text: "",
    style: { fontFamily: FONT, fontSize: 11, fill: PARCHMENT, fontWeight: "600" },
  });
  nameText.anchor.set(0.5);
  nameplate.addChild(plateBg, nameText);
  nameplate.position.set(0, 14);

  const emoteLayer = new Container();
  emoteLayer.visible = false;
  emoteLayer.position.set(0, EMOTE_BASE_Y);

  const sleepText = new Text({
    text: "zZz",
    style: { fontFamily: FONT, fontSize: 10, fill: 0x9fb8e8, fontWeight: "700" },
  });
  sleepText.anchor.set(0.5);
  sleepText.position.set(14, -36);
  sleepText.visible = false;

  const roleBadge = new Container();
  const roleBadgeBg = new Graphics();
  const roleBadgeText = new Text({
    text: "",
    style: { fontFamily: FONT, fontSize: 9, fill: PARCHMENT, fontWeight: "700", letterSpacing: 1 },
  });
  roleBadgeText.anchor.set(0.5);
  roleBadge.addChild(roleBadgeBg, roleBadgeText);
  roleBadge.position.set(0, -48);
  roleBadge.visible = false;

  root.addChild(shadow, localHalo, readyRing, body, crown, sleepText, roleBadge, nameplate, emoteLayer);

  let ready = false;
  let sleeping = false;
  let emoteAge = EMOTE_DURATION;
  let emoteBadge: Container | null = null;
  let currentFacing: VillageFacing = "right";

  const setName = (value: string): void => {
    nameText.text = truncateName(value);
    const w = nameText.width + 14;
    plateBg
      .clear()
      .roundRect(-w / 2, -8, w, 16, 8)
      .fill({ color: CHARCOAL, alpha: 0.82 })
      .roundRect(-w / 2, -8, w, 16, 8)
      .stroke({ width: 1, color: GOLD, alpha: 0.55 });
  };
  setName(name);

  const setStatus = (status: VillageAvatarStatus): void => {
    ready = status.isReady;
    readyRing.visible = status.isReady;
    localHalo.visible = status.isLocal;
    crown.visible = status.isHost;
    root.alpha = status.isConnected ? 1 : 0.45;
  };

  const setSleeping = (value: boolean): void => {
    sleeping = value;
    sleepText.visible = value;
    eyes.alpha = value ? 0.12 : 1;
    lantern.visible = !value;
    if (value) {
      readyRing.visible = false;
    }
  };

  const setRoleBadge = (role: string | null, color = GOLD): void => {
    if (!role) {
      roleBadge.visible = false;
      return;
    }
    roleBadgeText.text = role.toUpperCase();
    const w = roleBadgeText.width + 12;
    roleBadgeBg
      .clear()
      .roundRect(-w / 2, -7, w, 14, 7)
      .fill({ color: CHARCOAL, alpha: 0.9 })
      .roundRect(-w / 2, -7, w, 14, 7)
      .stroke({ width: 1.2, color, alpha: 0.95 });
    roleBadge.visible = true;
  };

  const setPose = (facing: VillageFacing, moving: boolean, elapsedSec: number): void => {
    currentFacing = facing;
    const dir = facing === "left" ? -1 : 1;
    body.scale.x = dir;
    eyes.x = 0.8;
    if (moving) {
      const step = Math.sin(elapsedSec * 14);
      body.y = -Math.abs(step) * 3;
      body.rotation = step * 0.08;
      body.scale.y = 1;
      feet.y = -1 - Math.max(0, step) * 3;
      feetLeft.y = -1 - Math.max(0, -step) * 3;
    } else {
      const breath = Math.sin(elapsedSec * 2.2);
      body.y = 0;
      body.rotation = 0;
      body.scale.y = 1 + breath * 0.025;
      feet.y = -1;
      feetLeft.y = -1;
    }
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
    if (ready) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 3.2);
      readyRing.alpha = 0.45 + pulse * 0.5;
      readyRing.scale.set(1 + pulse * 0.12);
    }
    const flicker = 0.8 + 0.2 * Math.sin(elapsedSec * 11 + (currentFacing === "left" ? 1 : 0)) + 0.08 * Math.sin(elapsedSec * 23);
    lanternGlow.alpha = flicker;
    lanternGlow.scale.set(0.9 + flicker * 0.2);

    if (sleeping) {
      const zPulse = (elapsedSec * 0.65) % 1;
      sleepText.position.set(13 + Math.sin(elapsedSec * 2) * 2.5, -34 - zPulse * 9);
      sleepText.alpha = Math.sin(zPulse * Math.PI) * 0.85;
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
      emoteLayer.y = EMOTE_BASE_Y - Math.min(emoteAge, 1.2) * 5 - Math.sin(emoteAge * 3) * 1.2;
      emoteLayer.alpha = clamp01((EMOTE_DURATION - emoteAge) / 0.5);
    }
  };

  return { root, setName, setStatus, setSleeping, setRoleBadge, setPose, showEmote, update };
};

export const createWalkTargetMarker = (): WalkTargetMarkerHandle => {
  const root = new Container();
  const ripple = new Graphics()
    .ellipse(0, 0, 16, 8)
    .stroke({ width: 2, color: GOLD })
    .ellipse(0, 0, 10, 5)
    .stroke({ width: 1, color: GOLD, alpha: 0.6 });
  const diamond = new Graphics()
    .poly([0, -5, 4, 0, 0, 5, -4, 0])
    .fill({ color: 0xffe08a })
    .poly([0, -5, 4, 0, 0, 5, -4, 0])
    .stroke({ width: 1, color: GOLD });
  root.addChild(ripple, diamond);
  root.visible = false;

  const LIFETIME = 0.65;
  let age = LIFETIME;

  const trigger = (x: number, y: number): void => {
    root.position.set(x, y);
    age = 0;
    root.visible = true;
    ripple.scale.set(0.3);
    ripple.alpha = 1;
    diamond.alpha = 1;
    diamond.scale.set(1);
  };

  const update = (deltaSec: number): void => {
    if (!root.visible) return;
    age += deltaSec;
    const t = clamp01(age / LIFETIME);
    if (t >= 1) {
      root.visible = false;
      return;
    }
    const out = 1 - Math.pow(1 - t, 3);
    ripple.scale.set(lerp(0.3, 1.7, out));
    ripple.alpha = 1 - t;
    diamond.alpha = 1 - t * t;
    diamond.scale.set(1 - t * 0.4);
  };

  return { root, trigger, update };
};
