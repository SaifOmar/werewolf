import { Container, Graphics, Text } from "pixi.js";
import type { NightEffectsHandle, NightInteractable, VoteBeamLine } from "./types";

type ActiveEffect = {
  root: Container;
  age: number;
  duration: number;
  animate: (progress: number, age: number) => void;
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const easeOut = (value: number): number => 1 - (1 - value) * (1 - value);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

const DREAM_EYE_SPOTS: ReadonlyArray<{ x: number; y: number; color: number }> = [
  { x: 95, y: 175, color: 0xe64848 },
  { x: 356, y: 132, color: 0xe8b84b },
  { x: 856, y: 185, color: 0xe64848 },
  { x: 1110, y: 418, color: 0x90c4ff },
  { x: 120, y: 585, color: 0xe8b84b },
  { x: 895, y: 745, color: 0xe64848 },
];

export const createNightEffects = (): NightEffectsHandle => {
  const root = new Container();

  const dreamLayer = new Container();
  dreamLayer.visible = false;
  root.addChild(dreamLayer);

  const dreamEyePairs = DREAM_EYE_SPOTS.map((spot, idx) => {
    const pair = new Container();
    pair.position.set(spot.x, spot.y);
    const glow = new Graphics().ellipse(0, 0, 18, 8).fill({ color: spot.color, alpha: 0.22 });
    glow.blendMode = "add";
    const eyes = new Graphics()
      .poly([-9, -2, -3, 0.8, -6.5, 2.4])
      .fill({ color: spot.color })
      .poly([9, -2, 3, 0.8, 6.5, 2.4])
      .fill({ color: spot.color });
    pair.addChild(glow, eyes);
    pair.alpha = 0;
    dreamLayer.addChild(pair);
    return { pair, eyes, phase: idx * 2.3 + 0.7, cycle: 7.5 + (idx % 3) * 2.2 };
  });

  const dreamWisps = Array.from({ length: 4 }, (_, idx) => {
    const g = new Graphics()
      .ellipse(0, 0, 34, 12)
      .fill({ color: 0x7a96c2, alpha: 0.08 })
      .ellipse(6, -2, 18, 7)
      .fill({ color: 0xa4c0e8, alpha: 0.09 });
    g.blendMode = "add";
    dreamLayer.addChild(g);
    return {
      g,
      baseY: 165 + idx * 165,
      speed: 22 + idx * 7,
      phase: idx * 310,
      dir: idx % 2 === 0 ? 1 : -1,
    };
  });

  const interactablesLayer = new Container();
  root.addChild(interactablesLayer);

  const tetherLayer = new Container();
  const tetherLine = new Graphics();
  const tetherOrb = new Graphics().circle(0, 0, 8).fill({ color: 0xff8c42, alpha: 0.35 }).circle(0, 0, 4).fill({ color: 0xffffff });
  tetherLine.blendMode = "add";
  tetherOrb.blendMode = "add";
  tetherLayer.addChild(tetherLine, tetherOrb);
  tetherLayer.visible = false;
  root.addChild(tetherLayer);

  const lantern = new Container();
  const lanternGlow = new Graphics();
  const lanternCore = new Graphics();
  lanternGlow.blendMode = "add";
  lanternCore.blendMode = "add";
  lantern.addChild(lanternGlow, lanternCore);
  lantern.alpha = 0;
  root.addChild(lantern);

  const voteBeamsLayer = new Container();
  root.addChild(voteBeamsLayer);

  const fx = new Container();
  root.addChild(fx);

  const active: ActiveEffect[] = [];
  let interactableSignature = "";
  let voteBeamsSignature = "";
  const interactableNodes: {
    id: string;
    kind: NightInteractable["kind"];
    node: Container;
    glow: Graphics;
    ring: Graphics;
    selected: boolean;
    nearest: boolean;
    phase: number;
  }[] = [];

  let lanternTarget = { x: 0, y: 0, alpha: 0, color: 0xffc864 };
  let lastLanternColor = -1;
  let lanternPlaced = false;
  let tetherState: { from: { x: number; y: number } | null; to: { x: number; y: number } | null; color: number } = {
    from: null,
    to: null,
    color: 0xff8c42,
  };
  let dreamActive = false;

  const addEffect = (effect: ActiveEffect): void => {
    active.push(effect);
    fx.addChild(effect.root);
  };

  const setInteractables: NightEffectsHandle["setInteractables"] = (items, nearestId) => {
    const signature = JSON.stringify([
      items.map(({ id, x, y, color, label, selected }) => [id, x, y, color, label, selected ?? false]),
      nearestId,
    ]);
    if (signature === interactableSignature) return;
    interactableSignature = signature;
    interactableNodes.length = 0;
    interactablesLayer.removeChildren().forEach((child) => child.destroy({ children: true }));
    items.forEach((item, index) => {
      const nearest = item.id === nearestId;
      const selected = item.kind === "player" && Boolean(item.selected);
      const node = new Container();
      node.position.set(item.x, item.y);
      const glow = new Graphics();
      const ring = new Graphics();
      glow.blendMode = "add";
      node.addChild(glow, ring);
      if (item.kind === "player") {
        glow.ellipse(0, 12, 38, 18).fill({ color: item.color, alpha: selected ? 0.28 : nearest ? 0.22 : 0.12 });
        ring.ellipse(0, 12, 27, 13).stroke({ width: nearest ? 3.2 : 2, color: nearest ? 0xfff2bd : item.color, alpha: nearest ? 1 : 0.84 });
        if (selected) {
          glow.ellipse(0, 12, 34, 17).stroke({ width: 5, color: item.color, alpha: 0.4 });
          ring.ellipse(0, 12, 34, 17).stroke({ width: 2, color: item.color, alpha: 0.88 });
          const tag = new Container();
          const tagText = new Text({
            text: "1",
            style: { fontFamily: "Georgia, serif", fontSize: 13, fontWeight: "700", fill: 0xffffff },
          });
          const backing = new Graphics()
            .roundRect(0, 0, 22, 22, 7)
            .fill({ color: 0x17120d, alpha: 0.96 })
            .roundRect(0, 0, 22, 22, 7)
            .stroke({ width: 1.5, color: item.color, alpha: 1 });
          tagText.position.set((22 - tagText.width) / 2, (22 - tagText.height) / 2 - 1);
          tag.addChild(backing, tagText);
          tag.position.set(20, -31);
          node.addChild(tag);
        }
      } else {
        glow
          .ellipse(0, 0, 50, 26)
          .fill({ color: item.color, alpha: nearest ? 0.16 : 0.1 })
          .ellipse(0, -18, 25, 40)
          .fill({ color: item.color, alpha: 0.09 });
        glow
          .moveTo(-14, -8)
          .lineTo(-8, -56)
          .lineTo(8, -56)
          .lineTo(14, -8)
          .closePath()
          .fill({ color: item.color, alpha: nearest ? 0.14 : 0.08 });
        ring.ellipse(0, 0, 36, 19).stroke({
          width: nearest ? 3.5 : 2.2,
          color: nearest ? 0xfff2bd : item.color,
          alpha: nearest ? 1 : 0.86,
        });
        for (let segment = 0; segment < 16; segment += 1) {
          const start = (segment * Math.PI) / 8;
          const end = start + Math.PI / 18;
          ring
            .moveTo(Math.cos(start) * 28, Math.sin(start) * 14)
            .lineTo(Math.cos(end) * 28, Math.sin(end) * 14)
            .stroke({ width: 2, color: nearest ? 0xffffff : item.color, alpha: nearest ? 0.95 : 0.74 });
        }
        const text = new Text({
          text: item.label.toUpperCase(),
          style: {
            fontFamily: "Cinzel, Georgia, serif",
            fontSize: 11,
            fontWeight: "600",
            fill: 0xf5e8c8,
            letterSpacing: 1,
          },
        });
        const width = text.width + 16;
        const backing = new Graphics()
          .roundRect(0, 0, width, 25, 8)
          .fill({ color: 0x17120d, alpha: 0.94 })
          .roundRect(0, 0, width, 25, 8)
          .stroke({ width: 1.2, color: nearest ? 0xfff2bd : item.color, alpha: nearest ? 1 : 0.82 });
        text.position.set(8, (25 - text.height) / 2 - 1);
        const pill = new Container();
        pill.addChild(backing, text);
        pill.position.set(-width / 2, -68);
        node.addChild(pill);
      }
      node.alpha = 0.92;
      node.scale.set(1);
      interactablesLayer.addChild(node);
      interactableNodes.push({
        id: item.id,
        kind: item.kind,
        node,
        glow,
        ring,
        selected,
        nearest,
        phase: index * 0.9,
      });
    });
  };

  const setVoteBeams: NightEffectsHandle["setVoteBeams"] = (beams: VoteBeamLine[]) => {
    const signature = JSON.stringify(beams.map(({ fromX, fromY, toX, toY, color }) => [fromX, fromY, toX, toY, color]));
    if (signature === voteBeamsSignature) return;
    voteBeamsSignature = signature;
    voteBeamsLayer.removeChildren().forEach((child) => child.destroy({ children: true }));
    beams.forEach(({ fromX, fromY, toX, toY, color }) => {
      const line = new Graphics()
        .moveTo(fromX, fromY)
        .lineTo(toX, toY)
        .stroke({ width: 8, color, alpha: 0.16 })
        .moveTo(fromX, fromY)
        .lineTo(toX, toY)
        .stroke({ width: 2.5, color, alpha: 0.78 });
      const direction = Math.atan2(toY - fromY, toX - fromX);
      const headX = toX - Math.cos(direction) * 24;
      const headY = toY - Math.sin(direction) * 24;
      const sideX = Math.cos(direction + Math.PI / 2) * 5;
      const sideY = Math.sin(direction + Math.PI / 2) * 5;
      const backX = headX - Math.cos(direction) * 7;
      const backY = headY - Math.sin(direction) * 7;
      const arrow = new Graphics()
        .moveTo(headX + Math.cos(direction) * 7, headY + Math.sin(direction) * 7)
        .lineTo(backX + sideX, backY + sideY)
        .lineTo(backX - Math.cos(direction) * 3, backY - Math.sin(direction) * 3)
        .lineTo(backX - sideX, backY - sideY)
        .closePath()
        .fill({ color, alpha: 0.92 });
      arrow.blendMode = "add";
      line.blendMode = "add";
      voteBeamsLayer.addChild(line, arrow);
    });
  };

  const setTether: NightEffectsHandle["setTether"] = (from, to, color = 0xff8c42) => {
    tetherState = { from, to, color };
    tetherLayer.visible = Boolean(from && to);
  };

  const setDreamAmbience: NightEffectsHandle["setDreamAmbience"] = (activeFlag) => {
    dreamActive = activeFlag;
    dreamLayer.visible = activeFlag;
  };

  const spawnBeam: NightEffectsHandle["spawnBeam"] = (fromX, fromY, toX, toY, color, durationSec = 1.4) => {
    const node = new Container();
    node.blendMode = "add";
    const line = new Graphics()
      .moveTo(fromX, fromY)
      .lineTo(toX, toY)
      .stroke({ width: 9, color, alpha: 0.14 })
      .moveTo(fromX, fromY)
      .lineTo(toX, toY)
      .stroke({ width: 3, color, alpha: 0.72 })
      .moveTo(fromX, fromY)
      .lineTo(toX, toY)
      .stroke({ width: 1, color: 0xffffff, alpha: 0.9 });
    const spark = new Graphics()
      .circle(0, 0, 8)
      .fill({ color, alpha: 0.24 })
      .circle(0, 0, 4)
      .fill({ color: 0xffffff });
    node.addChild(line, spark);
    const duration = Math.max(0.05, durationSec);
    addEffect({
      root: node,
      age: 0,
      duration,
      animate: (p) => {
        const t = easeOut(p);
        spark.position.set(mix(fromX, toX, t), mix(fromY, toY, t));
        spark.alpha = 1 - p * 0.7;
        line.alpha = 1 - p;
      },
    });
  };

  const spawnBurst: NightEffectsHandle["spawnBurst"] = (x, y, color, label, durationSec = 1.6) => {
    const node = new Container();
    const rings = new Graphics();
    rings.blendMode = "add";
    const sparks = Array.from({ length: 10 }, (_, i) => {
      const spark = new Graphics()
        .circle(0, 0, 3)
        .fill({ color: 0xffffff })
        .circle(0, 0, 6)
        .fill({ color, alpha: 0.45 });
      spark.blendMode = "add";
      spark.rotation = (i * Math.PI) / 5;
      node.addChild(spark);
      return spark;
    });
    node.addChild(rings);
    let badge: Container | undefined;
    if (label) {
      badge = new Container();
      const text = new Text({
        text: label.toUpperCase(),
        style: {
          fontFamily: "Cinzel, Georgia, serif",
          fontSize: 13,
          fontWeight: "600",
          fill: 0xf5e8c8,
          letterSpacing: 1,
        },
      });
      const padX = 10;
      const padY = 6;
      const backing = new Graphics()
        .roundRect(0, 0, text.width + padX * 2, text.height + padY * 2, 9)
        .fill({ color: 0x17120d, alpha: 0.92 })
        .roundRect(0, 0, text.width + padX * 2, text.height + padY * 2, 9)
        .stroke({ width: 1.2, color, alpha: 0.92 });
      text.position.set(padX, padY - 1);
      badge.addChild(backing, text);
      badge.position.set(x - (text.width + padX * 2) / 2, y - 42);
      node.addChild(badge);
    }
    const duration = Math.max(0.05, durationSec);
    addEffect({
      root: node,
      age: 0,
      duration,
      animate: (p, age) => {
        rings
          .clear()
          .circle(x, y, 8 + p * 56)
          .stroke({ width: 3, color, alpha: 1 - p })
          .circle(x, y, 5 + p * 34)
          .stroke({ width: 1.5, color: 0xffffff, alpha: (1 - p) * 0.8 });
        sparks.forEach((spark, i) => {
          const angle = (i * Math.PI) / 5;
          const distance = easeOut(p) * 48;
          spark.position.set(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance);
          spark.alpha = 1 - p;
        });
        if (badge) {
          badge.y = y - 42 - Math.min(age, 0.5) * 16;
          badge.alpha = clamp01((1 - p) * 1.7);
        }
      },
    });
  };

  const spawnSwapArc: NightEffectsHandle["spawnSwapArc"] = (x1, y1, x2, y2, color, durationSec = 1.5) => {
    const node = new Container();
    node.blendMode = "add";
    const paths = new Graphics();
    const midX = (x1 + x2) / 2;
    const span = Math.max(48, Math.abs(x2 - x1) * 0.34);
    paths.moveTo(x1, y1).quadraticCurveTo(midX, Math.min(y1, y2) - span, x2, y2).stroke({ width: 8, color, alpha: 0.16 });
    paths.moveTo(x1, y1).quadraticCurveTo(midX, Math.min(y1, y2) - span, x2, y2).stroke({ width: 2.2, color, alpha: 0.88 });
    paths.moveTo(x1, y1).quadraticCurveTo(midX, Math.max(y1, y2) + span, x2, y2).stroke({ width: 8, color, alpha: 0.16 });
    paths.moveTo(x1, y1).quadraticCurveTo(midX, Math.max(y1, y2) + span, x2, y2).stroke({ width: 2.2, color, alpha: 0.88 });
    const orbA = new Graphics().circle(0, 0, 11).fill({ color, alpha: 0.3 }).circle(0, 0, 5).fill({ color: 0xffffff });
    const orbB = new Graphics().circle(0, 0, 11).fill({ color, alpha: 0.3 }).circle(0, 0, 5).fill({ color: 0xffffff });
    node.addChild(paths, orbA, orbB);
    const duration = Math.max(0.05, durationSec);
    addEffect({
      root: node,
      age: 0,
      duration,
      animate: (p) => {
        const t = easeOut(p);
        const point = (progress: number, direction: number): [number, number] => {
          const px = mix(x1, x2, progress);
          const py =
            direction < 0
              ? (1 - progress) ** 2 * y1 + 2 * (1 - progress) * progress * (Math.min(y1, y2) - span) + progress ** 2 * y2
              : (1 - progress) ** 2 * y1 + 2 * (1 - progress) * progress * (Math.max(y1, y2) + span) + progress ** 2 * y2;
          return [px, py];
        };
        const a = point(t, -1);
        const b = point(1 - t, 1);
        orbA.position.set(a[0], a[1]);
        orbB.position.set(b[0], b[1]);
        node.alpha = 1 - p * 0.8;
      },
    });
  };

  const spawnHalo: NightEffectsHandle["spawnHalo"] = (x, y, color, durationSec = 2.2) => {
    const node = new Container();
    node.blendMode = "add";
    const halo = new Graphics();
    node.addChild(halo);
    const duration = Math.max(0.05, durationSec);
    addEffect({
      root: node,
      age: 0,
      duration,
      animate: (p, age) => {
        const pulse = 0.5 + Math.sin(age * 5) * 0.5;
        const radius = 23 + pulse * 8 + p * 12;
        halo
          .clear()
          .ellipse(x, y + 12, radius * 1.45, radius * 0.65)
          .stroke({ width: 5, color, alpha: (1 - p) * (0.12 + pulse * 0.15) })
          .ellipse(x, y + 12, radius * 1.1, radius * 0.48)
          .stroke({ width: 2, color, alpha: (1 - p) * (0.55 + pulse * 0.35) });
      },
    });
  };

  const spawnShockwave: NightEffectsHandle["spawnShockwave"] = (
    x,
    y,
    color,
    maxRadius = 340,
    durationSec = 1.6,
  ) => {
    const node = new Container();
    node.blendMode = "add";
    const wave = new Graphics();
    node.addChild(wave);
    const duration = Math.max(0.05, durationSec);
    addEffect({
      root: node,
      age: 0,
      duration,
      animate: (p) => {
        const t = easeOut(p);
        const r = 18 + t * maxRadius;
        const r2 = 12 + t * maxRadius * 0.72;
        wave
          .clear()
          .ellipse(x, y, r, r * 0.64)
          .stroke({ width: 6 * (1 - p * 0.6), color, alpha: (1 - p) * 0.5 })
          .ellipse(x, y, r, r * 0.64)
          .stroke({ width: 2, color: 0xffffff, alpha: (1 - p) * 0.65 })
          .ellipse(x, y, r2, r2 * 0.64)
          .stroke({ width: 3, color, alpha: (1 - p) * 0.35 });
      },
    });
  };

  const spawnPredatorEyes: NightEffectsHandle["spawnPredatorEyes"] = (x, y, durationSec = 3.2) => {
    const node = new Container();
    node.position.set(x, y - 46);
    const glow = new Graphics().ellipse(0, 0, 24, 11).fill({ color: 0xe62e2e, alpha: 0.34 });
    glow.blendMode = "add";
    const eyes = new Graphics()
      .poly([-12, -3, -3.5, 0.8, -8.5, 3])
      .fill({ color: 0xff3b3b })
      .poly([12, -3, 3.5, 0.8, 8.5, 3])
      .fill({ color: 0xff3b3b })
      .circle(-7.5, 0.4, 1.4)
      .fill({ color: 0xffe0a3 })
      .circle(7.5, 0.4, 1.4)
      .fill({ color: 0xffe0a3 });
    node.addChild(glow, eyes);
    const duration = Math.max(0.05, durationSec);
    addEffect({
      root: node,
      age: 0,
      duration,
      animate: (p, age) => {
        const fadeIn = clamp01(age / 0.25);
        const fadeOut = clamp01((1 - p) * 3);
        node.alpha = fadeIn * fadeOut;
        const pulse = 1 + Math.sin(age * 7) * 0.08;
        glow.scale.set(pulse);
      },
    });
  };

  return {
    root,
    setLantern: (visible, x, y, color = 0xffc864) => {
      if (visible && !lanternPlaced) {
        lantern.position.set(x, y);
        lanternPlaced = true;
      }
      if (!visible) lanternPlaced = false;
      lanternTarget = { x, y, alpha: visible ? 1 : 0, color };
    },
    setInteractables,
    setVoteBeams,
    setTether,
    setDreamAmbience,
    spawnBeam,
    spawnBurst,
    spawnSwapArc,
    spawnHalo,
    spawnShockwave,
    spawnPredatorEyes,
    update: (elapsedSec, deltaSec) => {
      voteBeamsLayer.alpha = 0.84 + 0.14 * Math.sin(elapsedSec * 3.5);
      const blend = 1 - Math.exp(-Math.max(0, deltaSec) * 8);
      lantern.position.set(mix(lantern.x, lanternTarget.x, blend), mix(lantern.y, lanternTarget.y, blend));
      lantern.alpha = mix(lantern.alpha, lanternTarget.alpha, blend);
      if (lanternTarget.color !== lastLanternColor) {
        lastLanternColor = lanternTarget.color;
        lanternGlow
          .clear()
          .circle(0, 0, 165)
          .fill({ color: lanternTarget.color, alpha: 0.07 })
          .circle(0, 0, 106)
          .fill({ color: lanternTarget.color, alpha: 0.11 })
          .circle(0, 0, 58)
          .fill({ color: lanternTarget.color, alpha: 0.16 });
        lanternCore
          .clear()
          .circle(0, 0, 26)
          .fill({ color: lanternTarget.color, alpha: 0.2 })
          .circle(0, 0, 10)
          .fill({ color: 0xffedbd, alpha: 0.26 });
      }
      const pulse = 1 + Math.sin(elapsedSec * 9) * 0.06;
      lanternCore.scale.set(pulse);

      if (tetherLayer.visible && tetherState.from && tetherState.to) {
        const { from, to, color } = tetherState;
        const midX = (from.x + to.x) / 2;
        const midY = (from.y + to.y) / 2 - 28 + Math.sin(elapsedSec * 5) * 6;
        tetherLine
          .clear()
          .moveTo(from.x, from.y - 16)
          .quadraticCurveTo(midX, midY, to.x, to.y - 16)
          .stroke({ width: 7, color, alpha: 0.18 })
          .moveTo(from.x, from.y - 16)
          .quadraticCurveTo(midX, midY, to.x, to.y - 16)
          .stroke({ width: 2.2, color: 0xffe4b8, alpha: 0.85 });
        const t = (elapsedSec * 0.9) % 1;
        const ox = (1 - t) ** 2 * from.x + 2 * (1 - t) * t * midX + t ** 2 * to.x;
        const oy = (1 - t) ** 2 * (from.y - 16) + 2 * (1 - t) * t * midY + t ** 2 * (to.y - 16);
        tetherOrb.position.set(ox, oy);
      }

      if (dreamActive) {
        dreamEyePairs.forEach((entry) => {
          const cyclePos = (elapsedSec + entry.phase) % entry.cycle;
          if (cyclePos < 2.2) {
            const fade = Math.sin((cyclePos / 2.2) * Math.PI);
            const blink = cyclePos > 1.0 && cyclePos < 1.18 ? 0.12 : 1;
            entry.pair.alpha = fade * 0.72;
            entry.eyes.scale.y = blink;
          } else {
            entry.pair.alpha = 0;
          }
        });
        dreamWisps.forEach((wisp) => {
          const rawX = ((elapsedSec * wisp.speed + wisp.phase) % 1360) - 80;
          const x = wisp.dir > 0 ? rawX : 1280 - rawX;
          wisp.g.position.set(x, wisp.baseY + Math.sin(elapsedSec * 0.9 + wisp.phase) * 18);
          wisp.g.alpha = 0.55 + Math.sin(elapsedSec * 1.4 + wisp.phase) * 0.3;
        });
      }

      interactableNodes.forEach((entry) => {
        const wave = 0.5 + Math.sin(elapsedSec * (entry.nearest ? 5.2 : 2.8) + entry.phase) * 0.5;
        entry.node.alpha = entry.nearest ? 0.86 + wave * 0.14 : 0.78 + wave * 0.18;
        const scale =
          entry.kind === "player"
            ? entry.nearest
              ? 1 + wave * 0.08
              : 1 + wave * 0.025
            : entry.nearest
              ? 1.06 + wave * 0.06
              : 0.98 + wave * 0.025;
        entry.node.scale.set(scale);
        entry.glow.alpha = entry.nearest || entry.selected ? 0.8 + wave * 0.2 : 0.72 + wave * 0.2;
        entry.ring.alpha = entry.nearest ? 0.86 + wave * 0.14 : 0.84;
      });

      for (let i = active.length - 1; i >= 0; i -= 1) {
        const effect = active[i];
        effect.age += Math.max(0, deltaSec);
        const progress = clamp01(effect.age / effect.duration);
        effect.animate(progress, effect.age);
        if (progress >= 1) {
          fx.removeChild(effect.root);
          effect.root.destroy({ children: true });
          active.splice(i, 1);
        }
      }
    },
    clear: () => {
      for (const effect of active) {
        fx.removeChild(effect.root);
        effect.root.destroy({ children: true });
      }
      active.length = 0;
      interactableSignature = "";
      voteBeamsSignature = "";
      voteBeamsLayer.removeChildren().forEach((child) => child.destroy({ children: true }));
      interactableNodes.length = 0;
      interactablesLayer.removeChildren().forEach((child) => child.destroy({ children: true }));
      tetherState = { from: null, to: null, color: 0xff8c42 };
      tetherLayer.visible = false;
      dreamActive = false;
      dreamLayer.visible = false;
      lanternTarget.alpha = 0;
      lantern.alpha = 0;
    },
  };
};
