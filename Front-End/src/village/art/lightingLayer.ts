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

const LM_SCALE = 0.25; // 300x210 lightmap upscaled with smooth linear filtering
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

  // 1. Real-time Multiply Lightmap Canvas -> Pixi Texture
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

  // 2. Soft additive warm-dawn wash (for Discussion / Results)
  const dawnTex = bakeCanvasTexture(300, 210, 1, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w * 0.85, h);
    g.addColorStop(0, "rgba(255, 214, 150, 0.32)");
    g.addColorStop(0.55, "rgba(255, 176, 102, 0.14)");
    g.addColorStop(1, "rgba(180, 130, 190, 0.04)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const dawnSprite = new Sprite(dawnTex);
  dawnSprite.width = VILLAGE_WORLD.WIDTH;
  dawnSprite.height = VILLAGE_WORLD.HEIGHT;
  dawnSprite.blendMode = "add";
  dawnSprite.alpha = 0;
  root.addChild(dawnSprite);

  // 3. Drifting translucent forest mist ribbons
  const mistTex = bakeCanvasTexture(280, 90, 1, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, w * 0.48);
    g.addColorStop(0, "rgba(148, 178, 224, 0.22)");
    g.addColorStop(0.55, "rgba(118, 148, 198, 0.1)");
    g.addColorStop(1, "rgba(118, 148, 198, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });

  const mistLayer = new Container();
  const mistWisps = [
    { x: 180, y: 180, sx: 1.5, sy: 1.1, speed: 9, phase: 0.2 },
    { x: 960, y: 210, sx: 1.4, sy: 1.0, speed: -7.5, phase: 1.8 },
    { x: 150, y: 690, sx: 1.6, sy: 1.2, speed: 8, phase: 3.1 },
    { x: 1010, y: 680, sx: 1.5, sy: 1.1, speed: -8.5, phase: 4.5 },
    { x: 600, y: 120, sx: 1.7, sy: 0.9, speed: 6, phase: 2.2 },
  ].map((cfg) => {
    const s = new Sprite(mistTex);
    s.anchor.set(0.5);
    s.scale.set(cfg.sx, cfg.sy);
    s.position.set(cfg.x, cfg.y);
    mistLayer.addChild(s);
    return { s, ...cfg };
  });
  root.addChild(mistLayer);

  // 4. Chimney smoke puffs curling into the twilight sky
  const smokeLayer = new Container();
  const smokePuffs = chimneys.flatMap((ch) =>
    Array.from({ length: 4 }, (_, i) => {
      const g = new Graphics().circle(0, 0, 8).fill({ color: 0xbac4d9, alpha: 0.22 });
      smokeLayer.addChild(g);
      return { g, originX: ch.x, originY: ch.y, phase: i * 0.25 + rand() * 0.15, speed: 0.16 + rand() * 0.06 };
    }),
  );
  root.addChild(smokeLayer);

  // 5. Golden Twilight Fireflies weaving near the clearing edge
  const fireflyLayer = new Container();
  const fireflies = Array.from({ length: 24 }, () => {
    const angle = rand() * Math.PI * 2;
    const dist = 240 + rand() * 320;
    const bx = VILLAGE_WORLD.CENTER_X + Math.cos(angle) * dist;
    const by = VILLAGE_WORLD.CENTER_Y + Math.sin(angle) * dist * 0.68;
    const g = new Graphics()
      .circle(0, 0, 6.5)
      .fill({ color: 0xffe484, alpha: 0.22 })
      .circle(0, 0, 2.2)
      .fill({ color: 0xfff7cc, alpha: 0.95 });
    g.blendMode = "add";
    fireflyLayer.addChild(g);
    return {
      g,
      bx,
      by,
      phase: rand() * Math.PI * 2,
      rx: 14 + rand() * 24,
      ry: 10 + rand() * 18,
      speed: 0.6 + rand() * 0.85,
    };
  });
  root.addChild(fireflyLayer);

  // 6. Soft cinematic edge vignette (single smooth gradient sprite — zero harsh rings!)
  const vignetteTex = bakeCanvasTexture(400, 280, 1, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.28, w * 0.5, h * 0.5, w * 0.62);
    g.addColorStop(0, "rgba(8, 6, 16, 0)");
    g.addColorStop(0.68, "rgba(8, 6, 16, 0.12)");
    g.addColorStop(1, "rgba(6, 5, 14, 0.56)");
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
    const grad = ctx.createRadialGradient(lx, ly, lr * 0.06, lx, ly, lr);
    grad.addColorStop(0, `rgba(${r},${g},${b},${Math.min(1, alpha)})`);
    grad.addColorStop(0.42, `rgba(${r},${g},${b},${Math.min(1, alpha * 0.52)})`);
    grad.addColorStop(0.76, `rgba(${r},${g},${b},${Math.min(1, alpha * 0.18)})`);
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

    // Redraw multiply lightmap every 2 frames (30Hz lighting update is visually seamless & silky fast)
    if (lightCtx && (frameCounter === 1 || frameCounter % 2 === 0)) {
      // Ambient color: Waiting (cozy twilight blue-violet) -> Day (warm bright cream) / Night (deep midnight indigo)
      const ambR = Math.round(lerp(lerp(118, 232, dayT), 42, nightT));
      const ambG = Math.round(lerp(lerp(132, 224, dayT), 50, nightT));
      const ambB = Math.round(lerp(lerp(178, 212, dayT), 88, nightT));

      lightCtx.globalCompositeOperation = "source-over";
      lightCtx.fillStyle = `rgb(${ambR},${ambG},${ambB})`;
      lightCtx.fillRect(0, 0, LM_W, LM_H);

      // Punch warm light pools out of the twilight/night shadow!
      lightCtx.globalCompositeOperation = "lighter";

      const staticStrength = lerp(1, 0.35, dayT);
      for (const l of staticLights) {
        const flick =
          l.flicker && l.flicker > 0
            ? 1 +
              l.flicker *
                (0.6 * Math.sin(elapsedSec * 7.8 + (l.phase ?? 0)) +
                  0.4 * Math.sin(elapsedSec * 14.2 + (l.phase ?? 0) * 1.7))
            : 1;
        let nightDim = 1;
        if (nightT > 0.01) {
          nightDim = l.kind === "window" ? lerp(1, 0.25, nightT) : l.kind === "fire" ? lerp(1, 0.45, nightT) : lerp(1, 0.5, nightT);
        }
        stampLight(lightCtx, l.x, l.y, l.radius * flick, l.color, l.intensity * staticStrength * nightDim);
      }

      for (const dl of dynamicLights) {
        stampLight(lightCtx, dl.x, dl.y, dl.radius, dl.color, dl.intensity * lerp(1, 0.3, dayT));
      }

      lightTex.source.update();
    }

    dawnSprite.alpha = dayT * 0.55;
    vignetteSprite.alpha = lerp(0.9, 0.45, dayT);

    // Animate forest mist
    const mistAlpha = lerp(0.58, 0.14, dayT) + nightT * 0.28;
    mistWisps.forEach((m) => {
      m.s.x = m.x + Math.sin(elapsedSec * 0.24 + m.phase) * 34;
      m.s.y = m.y + Math.cos(elapsedSec * 0.18 + m.phase) * 8;
      m.s.alpha = mistAlpha * (0.7 + 0.3 * Math.sin(elapsedSec * 0.5 + m.phase));
    });

    // Animate chimney smoke
    smokePuffs.forEach((p) => {
      const t = (elapsedSec * p.speed + p.phase) % 1;
      p.g.position.set(p.originX + t * 24 + Math.sin(t * 5 + p.phase * 8) * 5, p.originY - t * 56);
      p.g.scale.set(0.65 + t * 1.55);
      p.g.alpha = Math.sin(t * Math.PI) * lerp(0.35, 0.15, nightT);
    });

    // Animate fireflies
    const flyAlpha = lerp(0.92, 0.1, dayT);
    fireflies.forEach((f) => {
      const t = elapsedSec * f.speed + f.phase;
      f.g.position.set(f.bx + Math.cos(t) * f.rx, f.by + Math.sin(t * 1.35) * f.ry);
      const blink = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 + f.phase), 2);
      f.g.alpha = flyAlpha * blink;
    });
  };

  return { root, update };
};
