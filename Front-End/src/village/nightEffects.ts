import { Container, Graphics, Text } from "pixi.js";
import type { NightEffectsHandle, NightInteractable, VoteBeamLine } from "./types";

type ActiveEffect = { root: Container; age: number; duration: number; animate: (progress: number, age: number) => void };

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const easeOut = (value: number): number => 1 - (1 - value) * (1 - value);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export const createNightEffects = (): NightEffectsHandle => {
  const root = new Container();
  const interactablesLayer = new Container();
  root.addChild(interactablesLayer);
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
  const interactableNodes: { id: string; kind: NightInteractable["kind"]; node: Container; glow: Graphics; ring: Graphics; selected: boolean; nearest: boolean; phase: number }[] = [];
  let lanternTarget = { x: 0, y: 0, alpha: 0, color: 0xffc864 };
  let lastLanternColor = -1;
  let lanternPlaced = false;

  const addEffect = (effect: ActiveEffect): void => {
    active.push(effect);
    fx.addChild(effect.root);
  };

  const setInteractables: NightEffectsHandle["setInteractables"] = (items, nearestId) => {
    const signature = JSON.stringify([items.map(({ id, x, y, color, label, selected }) => [id, x, y, color, label, selected ?? false]), nearestId]);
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
        glow.ellipse(0, 12, 34, 16).fill({ color: item.color, alpha: selected ? 0.24 : 0.12 });
        ring.ellipse(0, 12, 26, 12).stroke({ width: nearest ? 3 : 2, color: item.color, alpha: nearest ? 1 : 0.82 });
        if (selected) {
          glow.ellipse(0, 12, 32, 16).stroke({ width: 5, color: item.color, alpha: 0.36 });
          ring.ellipse(0, 12, 32, 16).stroke({ width: 2, color: item.color, alpha: 0.82 });
          const tag = new Container();
          const tagText = new Text({ text: "1", style: { fontFamily: "Georgia, serif", fontSize: 13, fontWeight: "700", fill: 0xffffff } });
          const backing = new Graphics().roundRect(0, 0, 22, 22, 7).fill({ color: 0x17120d, alpha: 0.96 }).roundRect(0, 0, 22, 22, 7).stroke({ width: 1.5, color: item.color, alpha: 1 });
          tagText.position.set((22 - tagText.width) / 2, (22 - tagText.height) / 2 - 1);
          tag.addChild(backing, tagText);
          tag.position.set(20, -31);
          node.addChild(tag);
        }
      } else {
        glow.ellipse(0, 0, 47, 25).fill({ color: item.color, alpha: 0.09 }).ellipse(0, -17, 23, 37).fill({ color: item.color, alpha: 0.08 });
        glow.moveTo(-13, -8).lineTo(-8, -52).lineTo(8, -52).lineTo(13, -8).closePath().fill({ color: item.color, alpha: 0.08 });
        ring.ellipse(0, 0, 34, 18).stroke({ width: nearest ? 3.5 : 2, color: nearest ? 0xfff2bd : item.color, alpha: nearest ? 1 : 0.84 });
        for (let segment = 0; segment < 16; segment += 1) {
          const start = segment * Math.PI / 8;
          const end = start + Math.PI / 18;
          ring.moveTo(Math.cos(start) * 27, Math.sin(start) * 13).lineTo(Math.cos(end) * 27, Math.sin(end) * 13).stroke({ width: 2, color: nearest ? 0xffffff : item.color, alpha: nearest ? 0.95 : 0.72 });
        }
        const text = new Text({ text: item.label.toUpperCase(), style: { fontFamily: "Cinzel, Georgia, serif", fontSize: 11, fontWeight: "600", fill: 0xf5e8c8, letterSpacing: 1 } });
        const width = text.width + 16;
        const backing = new Graphics().roundRect(0, 0, width, 25, 8).fill({ color: 0x17120d, alpha: 0.94 }).roundRect(0, 0, width, 25, 8).stroke({ width: 1, color: item.color, alpha: nearest ? 1 : 0.78 });
        text.position.set(8, (25 - text.height) / 2 - 1);
        const pill = new Container();
        pill.addChild(backing, text);
        pill.position.set(-width / 2, -66);
        node.addChild(pill);
      }
      node.alpha = 0.92;
      node.scale.set(1);
      interactablesLayer.addChild(node);
      interactableNodes.push({ id: item.id, kind: item.kind, node, glow, ring, selected, nearest, phase: index * 0.9 });
    });
  };

  const setVoteBeams: NightEffectsHandle["setVoteBeams"] = (beams: VoteBeamLine[]) => {
    const signature = JSON.stringify(beams.map(({ fromX, fromY, toX, toY, color }) => [fromX, fromY, toX, toY, color]));
    if (signature === voteBeamsSignature) return;
    voteBeamsSignature = signature;
    voteBeamsLayer.removeChildren().forEach((child) => child.destroy({ children: true }));
    beams.forEach(({ fromX, fromY, toX, toY, color }) => {
      const line = new Graphics()
        .moveTo(fromX, fromY).lineTo(toX, toY).stroke({ width: 8, color, alpha: 0.16 })
        .moveTo(fromX, fromY).lineTo(toX, toY).stroke({ width: 2.5, color, alpha: 0.78 });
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

  const spawnBeam: NightEffectsHandle["spawnBeam"] = (fromX, fromY, toX, toY, color, durationSec = 1.4) => {
    const node = new Container();
    node.blendMode = "add";
    const line = new Graphics()
      .moveTo(fromX, fromY).lineTo(toX, toY).stroke({ width: 9, color, alpha: 0.14 })
      .moveTo(fromX, fromY).lineTo(toX, toY).stroke({ width: 3, color, alpha: 0.72 })
      .moveTo(fromX, fromY).lineTo(toX, toY).stroke({ width: 1, color: 0xffffff, alpha: 0.9 });
    const spark = new Graphics().circle(0, 0, 8).fill({ color, alpha: 0.24 }).circle(0, 0, 4).fill({ color: 0xffffff });
    node.addChild(line, spark);
    const duration = Math.max(0.05, durationSec);
    addEffect({ root: node, age: 0, duration, animate: (p) => {
      const t = easeOut(p);
      spark.position.set(mix(fromX, toX, t), mix(fromY, toY, t));
      spark.alpha = 1 - p * 0.7;
      line.alpha = 1 - p;
    } });
  };

  const spawnBurst: NightEffectsHandle["spawnBurst"] = (x, y, color, label, durationSec = 1.6) => {
    const node = new Container();
    const rings = new Graphics();
    rings.blendMode = "add";
    const sparks = Array.from({ length: 8 }, (_, i) => {
      const spark = new Graphics().circle(0, 0, 3).fill({ color: 0xffffff }).circle(0, 0, 6).fill({ color, alpha: 0.45 });
      spark.blendMode = "add";
      spark.rotation = i * Math.PI / 4;
      node.addChild(spark);
      return spark;
    });
    node.addChild(rings);
    let badge: Container | undefined;
    if (label) {
      badge = new Container();
      const text = new Text({ text: label.toUpperCase(), style: { fontFamily: "Cinzel, Georgia, serif", fontSize: 13, fontWeight: "600", fill: 0xf5e8c8, letterSpacing: 1 } });
      const padX = 10;
      const padY = 6;
      const backing = new Graphics().roundRect(0, 0, text.width + padX * 2, text.height + padY * 2, 9).fill({ color: 0x17120d, alpha: 0.92 }).roundRect(0, 0, text.width + padX * 2, text.height + padY * 2, 9).stroke({ width: 1, color, alpha: 0.9 });
      text.position.set(padX, padY - 1);
      badge.addChild(backing, text);
      badge.position.set(x - (text.width + padX * 2) / 2, y - 39);
      node.addChild(badge);
    }
    const duration = Math.max(0.05, durationSec);
    addEffect({ root: node, age: 0, duration, animate: (p, age) => {
      rings.clear().circle(x, y, 8 + p * 52).stroke({ width: 3, color, alpha: 1 - p }).circle(x, y, 5 + p * 31).stroke({ width: 1.5, color: 0xffffff, alpha: (1 - p) * 0.8 });
      sparks.forEach((spark, i) => {
        const angle = i * Math.PI / 4;
        const distance = easeOut(p) * 44;
        spark.position.set(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance);
        spark.alpha = 1 - p;
      });
      if (badge) {
        badge.y = y - 39 - Math.min(age, 0.5) * 15;
        badge.alpha = clamp01((1 - p) * 1.7);
      }
    } });
  };

  const spawnSwapArc: NightEffectsHandle["spawnSwapArc"] = (x1, y1, x2, y2, color, durationSec = 1.5) => {
    const node = new Container();
    node.blendMode = "add";
    const paths = new Graphics();
    const midX = (x1 + x2) / 2;
    const span = Math.max(45, Math.abs(x2 - x1) * 0.32);
    paths.moveTo(x1, y1).quadraticCurveTo(midX, Math.min(y1, y2) - span, x2, y2).stroke({ width: 7, color, alpha: 0.16 });
    paths.moveTo(x1, y1).quadraticCurveTo(midX, Math.min(y1, y2) - span, x2, y2).stroke({ width: 2, color, alpha: 0.85 });
    paths.moveTo(x1, y1).quadraticCurveTo(midX, Math.max(y1, y2) + span, x2, y2).stroke({ width: 7, color, alpha: 0.16 });
    paths.moveTo(x1, y1).quadraticCurveTo(midX, Math.max(y1, y2) + span, x2, y2).stroke({ width: 2, color, alpha: 0.85 });
    const orbA = new Graphics().circle(0, 0, 10).fill({ color, alpha: 0.28 }).circle(0, 0, 5).fill({ color: 0xffffff });
    const orbB = new Graphics().circle(0, 0, 10).fill({ color, alpha: 0.28 }).circle(0, 0, 5).fill({ color: 0xffffff });
    node.addChild(paths, orbA, orbB);
    const duration = Math.max(0.05, durationSec);
    addEffect({ root: node, age: 0, duration, animate: (p) => {
      const t = easeOut(p);
      const point = (progress: number, direction: number): [number, number] => {
        const px = mix(x1, x2, progress);
        const py = direction < 0 ? (1 - progress) ** 2 * y1 + 2 * (1 - progress) * progress * (Math.min(y1, y2) - span) + progress ** 2 * y2 : (1 - progress) ** 2 * y1 + 2 * (1 - progress) * progress * (Math.max(y1, y2) + span) + progress ** 2 * y2;
        return [px, py];
      };
      const a = point(t, -1);
      const b = point(1 - t, 1);
      orbA.position.set(a[0], a[1]);
      orbB.position.set(b[0], b[1]);
      node.alpha = 1 - p * 0.8;
    } });
  };

  const spawnHalo: NightEffectsHandle["spawnHalo"] = (x, y, color, durationSec = 2.2) => {
    const node = new Container();
    node.blendMode = "add";
    const halo = new Graphics();
    node.addChild(halo);
    const duration = Math.max(0.05, durationSec);
    addEffect({ root: node, age: 0, duration, animate: (p, age) => {
      const pulse = 0.5 + Math.sin(age * 5) * 0.5;
      const radius = 23 + pulse * 8 + p * 12;
      halo.clear().ellipse(x, y + 12, radius * 1.45, radius * 0.65).stroke({ width: 5, color, alpha: (1 - p) * (0.12 + pulse * 0.15) }).ellipse(x, y + 12, radius * 1.1, radius * 0.48).stroke({ width: 2, color, alpha: (1 - p) * (0.55 + pulse * 0.35) });
    } });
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
    spawnBeam,
    spawnBurst,
    spawnSwapArc,
    spawnHalo,
    update: (elapsedSec, deltaSec) => {
      voteBeamsLayer.alpha = 0.84 + 0.14 * Math.sin(elapsedSec * 3.5);
      const blend = 1 - Math.exp(-Math.max(0, deltaSec) * 8);
      lantern.position.set(mix(lantern.x, lanternTarget.x, blend), mix(lantern.y, lanternTarget.y, blend));
      lantern.alpha = mix(lantern.alpha, lanternTarget.alpha, blend);
      if (lanternTarget.color !== lastLanternColor) {
        lastLanternColor = lanternTarget.color;
        lanternGlow
          .clear()
          .circle(0, 0, 155).fill({ color: lanternTarget.color, alpha: 0.06 })
          .circle(0, 0, 102).fill({ color: lanternTarget.color, alpha: 0.1 })
          .circle(0, 0, 56).fill({ color: lanternTarget.color, alpha: 0.15 });
        lanternCore
          .clear()
          .circle(0, 0, 26).fill({ color: lanternTarget.color, alpha: 0.18 })
          .circle(0, 0, 10).fill({ color: 0xffedbd, alpha: 0.25 });
      }
      const pulse = 1 + Math.sin(elapsedSec * 9) * 0.06;
      lanternCore.scale.set(pulse);
      interactableNodes.forEach((entry) => {
        const wave = 0.5 + Math.sin(elapsedSec * (entry.nearest ? 5.2 : 2.8) + entry.phase) * 0.5;
        entry.node.alpha = entry.nearest ? 0.84 + wave * 0.16 : 0.76 + wave * 0.18;
        const scale = entry.kind === "player" ? (entry.nearest ? 1 + wave * 0.08 : 1 + wave * 0.025) : (entry.nearest ? 1.06 + wave * 0.06 : 0.98 + wave * 0.025);
        entry.node.scale.set(scale);
        entry.glow.alpha = entry.nearest || entry.selected ? 0.78 + wave * 0.22 : 0.7 + wave * 0.2;
        entry.ring.alpha = entry.nearest ? 0.82 + wave * 0.18 : 0.84;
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
      lanternTarget.alpha = 0;
      lantern.alpha = 0;
    },
  };
};
