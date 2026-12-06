import { Texture } from "pixi.js";

export const INK = "#120d1a";
export const INK_HEX = 0x120d1a;
export const GOLD_HEX = 0xf0c45a;
export const EMERALD_HEX = 0x3ce896;
export const CRIMSON_HEX = 0xd94856;
export const PARCHMENT_HEX = 0xf5ebd6;

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const hashString = (value: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

export const createRandom = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

export const hexToCss = (hex: number, alpha = 1): string => {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
};

export const shadeHex = (color: number, factor: number): number => {
  const r = Math.round(Math.min(255, Math.max(0, ((color >> 16) & 255) * factor)));
  const g = Math.round(Math.min(255, Math.max(0, ((color >> 8) & 255) * factor)));
  const b = Math.round(Math.min(255, Math.max(0, (color & 255) * factor)));
  return (r << 16) | (g << 8) | b;
};

export const mixHex = (a: number, b: number, t: number): number => {
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(lerp(ar, br, t));
  const g = Math.round(lerp(ag, bg, t));
  const bl = Math.round(lerp(ab, bb, t));
  return (r << 16) | (g << 8) | bl;
};

/** 2D smooth value noise in [0, 1] */
export const createNoise2D = (seed: number): ((x: number, y: number) => number) => {
  const hash2 = (ix: number, iy: number): number => {
    let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smooth(x - ix);
    const fy = smooth(y - iy);
    const v00 = hash2(ix, iy);
    const v10 = hash2(ix + 1, iy);
    const v01 = hash2(ix, iy + 1);
    const v11 = hash2(ix + 1, iy + 1);
    return lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fy);
  };
};

export const fbm2D = (noise: (x: number, y: number) => number, x: number, y: number, octaves = 3): number => {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += noise(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
};

/** Create a crisp high-DPI offscreen canvas, run drawer in logical units, return a Pixi Texture */
export const bakeCanvasTexture = (
  logicalWidth: number,
  logicalHeight: number,
  scale: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): Texture => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(logicalWidth * scale));
  canvas.height = Math.max(1, Math.round(logicalHeight * scale));
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.scale(scale, scale);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    draw(ctx, logicalWidth, logicalHeight);
  }
  return Texture.from(canvas);
};
