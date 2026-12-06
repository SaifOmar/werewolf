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

  // 1. Real-time Multiply Darkness Lightmap (True oppressive night!)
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

  // 2. Soft warm dawn wash (only visible in Discussion / Results)
  const dawnTex = bakeCanvasTexture(300, 210, 1, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w * 0.85, h);
    g.addColorStop(0, "rgba(235, 185, 128, 0.26)");
    g.addColorStop(0.55, "rgba(210, 145, 86, 0.12)");
    g.addColorStop(1, "rgba(120, 95, 130, 0.03)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const dawnSprite = new Sprite(dawnTex);
  dawnSprite.width = VILLAGE_WORLD.WIDTH;
  dawnSprite.height = VILLAGE_WORLD.HEIGHT;
  dawnSprite.blendMode = "add";
  dawnSprite.alpha = 0;
  root.addChild(dawnSprite);

  // 3. Subtle dark chimney smoke wisps (NO white snow-like ground fog!)
  const smokeLayer = new Container();
  const smokePuffs = chimneys.flatMap((ch) =>
    Array.from({ length: 4 }, (_, i) => {
      const g = new Graphics().circle(0, 0, 7.5).fill({ color: 0x3b404c, alpha: 0.28 });
      smokeLayer.addChild(g);
      return { g, originX: ch.x, originY: ch.y, phase: i * 0.25 + rand() * 0.15, speed: 0.15 + rand() * 0.06 };
    }),
  );
  root.addChild(smokeLayer);

  // 4. Sparse dim floating ash/ember motes drifting from the bonfire (NOT bright fairy sparkles!)
  const moteLayer = new Container();
  const motes = Array.from({ length: 14 }, () => {
    const angle = rand() * Math.PI * 2;
    const dist = 70 + rand() * 260;
    const bx = VILLAGE_WORLD.CENTER_X + Math.cos(angle) * dist;
    const by = VILLAGE_WORLD.CENTER_Y + Math.sin(angle) * dist * 0.68;
    const g = new Graphics()
      .circle(0, 0, 4)
      .fill({ color: 0xe68b38, alpha: 0.14 })
      .circle(0, 0, 1.4)
      .fill({ color: 0xffc878, alpha: 0.72 });
    g.blendMode = "add";
    moteLayer.addChild(g);
    return {
      g,
      bx,
      by,
      phase: rand() * Math.PI * 2,
      rx: 12 + rand() * 20,
      ry: 10 + rand() * 16,
      speed: 0.45 + rand() * 0.6,
    };
  });
  root.addChild(moteLayer);

  // 5. Deep gothic night vignette framing the forest perimeter into darkness
  const vignetteTex = bakeCanvasTexture(400, 280, 1, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.22, w * 0.5, h * 0.5, w * 0.62);
    g.addColorStop(0, "rgba(4, 4, 8, 0)");
    g.addColorStop(0.58, "rgba(4, 4, 9, 0.24)");
    g.addColorStop(0.84, "rgba(3, 3, 8, 0.58)");
    g.addColorStop(1, "rgba(2, 2, 6, 0.84)");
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
    grad.addColorStop(0.38, `rgba(${r},${g},${b},${Math.min(1, alpha * 0.48)})`);
    grad.addColorStop(0.72, `rgba(${r},${g},${b},${Math.min(1, alpha * 0.14)})`);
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
      // TRUE DARK NIGHT in waiting mode (~64,70,84 ambient -> deep moody night outside firelight!)
      const ambR = Math.round(lerp(lerp(62, 218, dayT), 24, nightT));
      const ambG = Math.round(lerp(lerp(68, 208, dayT), 28, nightT));
      const ambB = Math.round(lerp(lerp(82, 196, dayT), 44, nightT));

      lightCtx.globalCompositeOperation = "source-over";
      lightCtx.fillStyle = `rgb(${ambR},${ambG},${ambB})`;
      lightCtx.fillRect(0, 0, LM_W, LM_H);

      lightCtx.globalCompositeOperation = "lighter";

      const staticStrength = lerp(1, 0.32, dayT);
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
    vignetteSprite.alpha = lerp(0.95, 0.48, dayT);

    smokePuffs.forEach((p) => {
      const t = (elapsedSec * p.speed + p.phase) % 1;
      p.g.position.set(p.originX + t * 22 + Math.sin(t * 5 + p.phase * 8) * 5, p.originY - t * 54);
      p.g.scale.set(0.65 + t * 1.5);
      p.g.alpha = Math.sin(t * Math.PI) * lerp(0.32, 0.15, nightT);
    });

    const moteAlpha = lerp(0.75, 0.08, dayT);
    motes.forEach((m) => {
      const t = elapsedSec * m.speed + m.phase;
      m.g.position.set(m.bx + Math.cos(t) * m.rx, m.by + Math.sin(t * 1.3) * m.ry - (Math.sin(t * 0.5) + 1) * 6);
      const blink = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.2 + m.phase), 2);
      m.g.alpha = moteAlpha * blink;
    });
  };

  return { root, update };
};
