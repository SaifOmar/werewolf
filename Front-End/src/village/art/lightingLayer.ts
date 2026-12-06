import { Container, Graphics, Sprite, Texture } from "pixi.js";
import { VILLAGE_WORLD } from "@werewolf/shared";
import { bakeCanvasTexture, createRandom, lerp } from "./prng";
import type { WorldLightSource } from "./worldProps";

export interface DynamicLight {
  x: number;
  y: number;
  radius: number;
  color: string;
  intensity: number;
}

export interface LightingSystemHandle {
  root: Container;
  update: (
    elapsedSec: number,
    deltaSec: number,
    dayT: number,
    nightT: number,
    dynamicLights: DynamicLight[],
  ) => void;
}

const LM_SCALE = 0.25;
const LM_W = Math.round(VILLAGE_WORLD.WIDTH * LM_SCALE);
const LM_H = Math.round(VILLAGE_WORLD.HEIGHT * LM_SCALE);

const parseHexRgb = (hex: string): [number, number, number] => {
  const clean = hex.replace("#", "");
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export const createLightingSystem = (
  staticLights: WorldLightSource[],
  chimneys: Array<{ x: number; y: number }>,
): LightingSystemHandle => {
  const root = new Container();
  const rand = createRandom(6120);

  // 1. Real-time Multiply Lightmap: Readable Cool Moonlit Blue-Slate Night (70% cool / 30% warm!)
  const lightCanvas = document.createElement("canvas");
  lightCanvas.width = LM_W;
  lightCanvas.height = LM_H;
  const lightCtx = lightCanvas.getContext("2d");
  const lightTex = Texture.from(lightCanvas);
  const lightSprite = new Sprite(lightTex);
  lightSprite.width = VILLAGE_WORLD.WIDTH;
  lightSprite.height = VILLAGE_WORLD.HEIGHT;
  lightSprite.blendMode = "multiply";
  root.addChild(lightSprite);

  // 2. Soft warm dawn wash (for Discussion / Results)
  const dawnTex = bakeCanvasTexture(300, 210, 1, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w * 0.85, h);
    g.addColorStop(0, "rgba(238, 192, 134, 0.26)");
    g.addColorStop(0.55, "rgba(214, 150, 90, 0.12)");
    g.addColorStop(1, "rgba(120, 100, 138, 0.03)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const dawnSprite = new Sprite(dawnTex);
  dawnSprite.width = VILLAGE_WORLD.WIDTH;
  dawnSprite.height = VILLAGE_WORLD.HEIGHT;
  dawnSprite.blendMode = "add";
  dawnSprite.alpha = 0;
  root.addChild(dawnSprite);

  // 3. Thin curling chimney smoke
  const smokeLayer = new Container();
  const smokePuffs = chimneys.flatMap((ch) =>
    Array.from({ length: 4 }, (_, i) => {
      const g = new Graphics().circle(0, 0, 6.5).fill({ color: 0x4b5769, alpha: 0.24 });
      smokeLayer.addChild(g);
      return { g, originX: ch.x, originY: ch.y, phase: i * 0.25 + rand() * 0.15, speed: 0.14 + rand() * 0.05 };
    }),
  );
  root.addChild(smokeLayer);

  // 4. Touch of horror: a few dark nocturnal moths fluttering near the firelight edge + drifting ember ash!
  const mothLayer = new Container();
  const moths = Array.from({ length: 5 }, (_, i) => {
    const g = new Graphics()
      .poly([0, 0, -4.5, -2.2, -3.5, 2.2])
      .fill({ color: 0x1a1e28 })
      .poly([0, 0, 4.5, -2.2, 3.5, 2.2])
      .fill({ color: 0x1a1e28 });
    mothLayer.addChild(g);
    return {
      g,
      angle: (i / 5) * Math.PI * 2,
      radius: 82 + rand() * 58,
      speed: 0.55 + rand() * 0.45,
      phase: rand() * Math.PI * 2,
    };
  });
  root.addChild(mothLayer);

  // 5. Sparse warm drifting bonfire ash motes
  const moteLayer = new Container();
  const motes = Array.from({ length: 12 }, () => {
    const angle = rand() * Math.PI * 2;
    const dist = 55 + rand() * 210;
    const bx = VILLAGE_WORLD.CENTER_X + Math.cos(angle) * dist;
    const by = VILLAGE_WORLD.CENTER_Y + Math.sin(angle) * dist * 0.65;
    const g = new Graphics()
      .circle(0, 0, 3.6)
      .fill({ color: 0xeb923c, alpha: 0.14 })
      .circle(0, 0, 1.3)
      .fill({ color: 0xffd284, alpha: 0.72 });
    g.blendMode = "add";
    moteLayer.addChild(g);
    return {
      g,
      bx,
      by,
      phase: rand() * Math.PI * 2,
      rx: 12 + rand() * 18,
      ry: 9 + rand() * 14,
      speed: 0.45 + rand() * 0.55,
    };
  });
  root.addChild(moteLayer);

  // 6. Restrained horror edge vignette (NEVER crushes buildings/puddles/den into black!)
  const vignetteTex = bakeCanvasTexture(400, 280, 1, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.34, w * 0.5, h * 0.5, w * 0.64);
    g.addColorStop(0, "rgba(6, 9, 14, 0)");
    g.addColorStop(0.72, "rgba(6, 9, 14, 0.14)");
    g.addColorStop(1, "rgba(5, 7, 13, 0.54)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const vignetteSprite = new Sprite(vignetteTex);
  vignetteSprite.width = VILLAGE_WORLD.WIDTH;
  vignetteSprite.height = VILLAGE_WORLD.HEIGHT;
  root.addChild(vignetteSprite);

  const stampLight = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: string,
    alpha: number,
  ): void => {
    if (alpha <= 0.01) return;
    const lx = x * LM_SCALE;
    const ly = y * LM_SCALE;
    const lr = radius * LM_SCALE;
    const [r, g, b] = parseHexRgb(color);
    const grad = ctx.createRadialGradient(lx, ly, lr * 0.05, lx, ly, lr);
    grad.addColorStop(0, `rgba(${r},${g},${b},${Math.min(1, alpha)})`);
    grad.addColorStop(0.4, `rgba(${r},${g},${b},${Math.min(1, alpha * 0.48)})`);
    grad.addColorStop(0.74, `rgba(${r},${g},${b},${Math.min(1, alpha * 0.15)})`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();
  };

  let frameCounter = 0;

  const update = (
    elapsedSec: number,
    _deltaSec: number,
    dayT: number,
    nightT: number,
    dynamicLights: DynamicLight[],
  ): void => {
    frameCounter += 1;

    if (lightCtx && (frameCounter === 1 || frameCounter % 2 === 0)) {
      // Balanced readable cool moonlit blue-slate night (~108, 126, 152) — outer village stays crisp & eerie!
      const ambR = Math.round(lerp(lerp(106, 224, dayT), 36, nightT));
      const ambG = Math.round(lerp(lerp(124, 214, dayT), 44, nightT));
      const ambB = Math.round(lerp(lerp(152, 202, dayT), 68, nightT));

      lightCtx.globalCompositeOperation = "source-over";
      // Subtle off-screen upper-left cool moonlight falloff gradient across the village!
      const moonGrad = lightCtx.createLinearGradient(0, 0, LM_W, LM_H);
      moonGrad.addColorStop(0, `rgb(${Math.min(255, ambR + 24)},${Math.min(255, ambG + 28)},${Math.min(255, ambB + 32)})`);
      moonGrad.addColorStop(0.55, `rgb(${ambR},${ambG},${ambB})`);
      moonGrad.addColorStop(1, `rgb(${Math.max(18, ambR - 22)},${Math.max(22, ambG - 22)},${Math.max(30, ambB - 24)})`);
      lightCtx.fillStyle = moonGrad;
      lightCtx.fillRect(0, 0, LM_W, LM_H);

      lightCtx.globalCompositeOperation = "lighter";

      const staticStrength = lerp(1, 0.34, dayT);
      for (const l of staticLights) {
        const flick =
          l.flicker && l.flicker > 0
            ? 1 +
              l.flicker *
                (0.6 * Math.sin(elapsedSec * 8.2 + (l.phase ?? 0)) +
                  0.4 * Math.sin(elapsedSec * 14.8 + (l.phase ?? 0) * 1.7))
            : 1;
        let nightDim = 1;
        if (nightT > 0.01) {
          nightDim = l.kind === "window" ? lerp(1, 0.25, nightT) : l.kind === "fire" ? lerp(1, 0.45, nightT) : lerp(1, 0.5, nightT);
        }
        stampLight(lightCtx, l.x, l.y, l.radius * flick, l.color, l.intensity * staticStrength * nightDim);
      }

      for (const dl of dynamicLights) {
        stampLight(lightCtx, dl.x, dl.y, dl.radius, dl.color, dl.intensity * lerp(1, 0.28, dayT));
      }

      lightTex.source.update();
    }

    dawnSprite.alpha = dayT * 0.48;
    vignetteSprite.alpha = lerp(0.85, 0.42, dayT);

    smokePuffs.forEach((p) => {
      const t = (elapsedSec * p.speed + p.phase) % 1;
      p.g.position.set(p.originX + t * 22 + Math.sin(t * 5 + p.phase * 8) * 5, p.originY - t * 50);
      p.g.scale.set(0.6 + t * 1.4);
      p.g.alpha = Math.sin(t * Math.PI) * lerp(0.28, 0.12, nightT);
    });

    // Fluttering nocturnal moths circling dimly around the firelight halo
    const mothAlpha = lerp(0.65, 0.05, dayT);
    moths.forEach((m) => {
      const a = m.angle + elapsedSec * m.speed;
      const r = m.radius + Math.sin(elapsedSec * 1.9 + m.phase) * 16;
      m.g.position.set(
        VILLAGE_WORLD.CENTER_X + Math.cos(a) * r,
        VILLAGE_WORLD.CENTER_Y - 10 + Math.sin(a) * r * 0.58 + Math.sin(elapsedSec * 6 + m.phase) * 4,
      );
      m.g.scale.set(0.6 + 0.4 * Math.abs(Math.sin(elapsedSec * 22 + m.phase)), 1);
      m.g.alpha = mothAlpha;
    });

    const moteAlpha = lerp(0.72, 0.08, dayT);
    motes.forEach((m) => {
      const t = elapsedSec * m.speed + m.phase;
      m.g.position.set(m.bx + Math.cos(t) * m.rx, m.by + Math.sin(t * 1.3) * m.ry - (Math.sin(t * 0.5) + 1) * 6);
      const blink = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.2 + m.phase), 2);
      m.g.alpha = moteAlpha * blink;
    });
  };

  return { root, update };
};
