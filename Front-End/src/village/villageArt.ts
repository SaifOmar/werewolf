import { Container, Graphics } from "pixi.js";
import type {
  VillageAvatarHandle,
  VillageEnvironmentHandle,
  VillageMode,
  WalkTargetMarkerHandle,
} from "./types";
import { buildTexturedGround } from "./art/groundTexture";
import { buildWorldProps, type WorldObstacle, type WorldProp } from "./art/worldProps";
import { createRiggedAvatar } from "./art/avatarRig";
import { createLightingSystem, type DynamicLight } from "./art/lightingLayer";
import { clamp01, GOLD_HEX, lerp } from "./art/prng";

export type { DynamicLight } from "./art/lightingLayer";

export interface LayeredVillageEnvironmentHandle extends VillageEnvironmentHandle {
  groundLayer: Container;
  sortableProps: WorldProp[];
  atmosphereLayer: Container;
  obstacles: WorldObstacle[];
  updateWithLights: (elapsedSec: number, mode: VillageMode, dynamicLights: DynamicLight[], moodOverride?: number) => void;
}

export const createVillageEnvironment = (): LayeredVillageEnvironmentHandle => {
  const ground = buildTexturedGround();
  const world = buildWorldProps();
  const lighting = createLightingSystem(world.lights, world.chimneys);

  const root = new Container();
  const groundLayer = ground.root;
  const atmosphereLayer = lighting.root;

  let mood = 0;
  let lastElapsed = 0;

  const updateWithLights = (elapsedSec: number, mode: VillageMode, dynamicLights: DynamicLight[], moodOverride?: number): void => {
    const delta = Math.max(0, Math.min(0.1, elapsedSec - lastElapsed));
    lastElapsed = elapsedSec;
    const targetMood =
      moodOverride !== undefined
        ? moodOverride
        : mode === "discussion" || mode === "results"
          ? 1
          : mode === "night"
            ? -1
            : mode === "role"
              ? -0.28
              : 0;
    const rate = moodOverride !== undefined ? 5.2 : 2.4;
    mood = lerp(mood, targetMood, 1 - Math.exp(-delta * rate));
    const dayT = Math.max(0, mood);
    const nightT = Math.max(0, -mood);

    // Gentle arcane compass pulse + moonlit puddle ripples
    ground.runeGlow.alpha = lerp(0.2 + 0.12 * Math.sin(elapsedSec * 1.7), 0.06, Math.max(dayT, nightT));
    ground.update(elapsedSec);

    // Update animated props (campfire flames, embers, card candle, tree sway, omen flame)
    for (const prop of world.props) {
      prop.update?.(elapsedSec, delta, dayT, nightT);
    }

    // Update real-time multiply lightmap + fireflies + mist + chimney smoke
    lighting.update(elapsedSec, delta, dayT, nightT, dynamicLights);
  };

  const update = (elapsedSec: number, mode: VillageMode): void => {
    updateWithLights(elapsedSec, mode, []);
  };

  return {
    root,
    groundLayer,
    sortableProps: world.props,
    atmosphereLayer,
    obstacles: world.obstacles,
    update,
    updateWithLights,
  };
};

export const createVillageAvatar = (playerId: string, name: string): VillageAvatarHandle =>
  createRiggedAvatar(playerId, name);

export const createWalkTargetMarker = (): WalkTargetMarkerHandle => {
  const root = new Container();
  const ripple = new Graphics()
    .ellipse(0, 0, 18, 9)
    .stroke({ width: 2.2, color: GOLD_HEX })
    .ellipse(0, 0, 11, 5.5)
    .stroke({ width: 1.2, color: 0xfff0b5, alpha: 0.75 });
  const diamond = new Graphics()
    .poly([0, -6, 4.5, 0, 0, 6, -4.5, 0])
    .fill({ color: 0xffe89c })
    .poly([0, -6, 4.5, 0, 0, 6, -4.5, 0])
    .stroke({ width: 1.4, color: GOLD_HEX });
  root.addChild(ripple, diamond);
  root.visible = false;

  const LIFETIME = 0.65;
  let age = LIFETIME;

  const trigger = (x: number, y: number): void => {
    root.position.set(x, y);
    age = 0;
    root.visible = true;
    ripple.scale.set(0.35);
    ripple.alpha = 1;
    diamond.alpha = 1;
    diamond.scale.set(1);
  };

  const update = (deltaSec: number): void => {
    if (!root.visible) return;
    age += deltaSec;
    if (age >= LIFETIME) {
      root.visible = false;
      return;
    }
    const t = clamp01(age / LIFETIME);
    const ease = 1 - Math.pow(1 - t, 3);
    ripple.scale.set(0.35 + ease * 1.1);
    ripple.alpha = 1 - t;
    diamond.y = -ease * 12;
    diamond.scale.set(1 - t * 0.45);
    diamond.alpha = 1 - t;
  };

  return { root, trigger, update };
};
