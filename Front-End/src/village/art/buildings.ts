import type { Texture } from "pixi.js";
import { bakeCanvasTexture, INK, lerp } from "./prng";

/** Helper: draw a jagged/slightly hand-wobbly polygon path for ancient medieval wear */
const tracePoly = (ctx: CanvasRenderingContext2D, pts: Array<[number, number]>): void => {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
};

/** Helper: damp rot/moss gradient rising along bottom of weathered wall */
const drawWallRot = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void => {
  const g = ctx.createLinearGradient(x, y + h, x, y);
  g.addColorStop(0, "rgba(24, 38, 32, 0.72)");
  g.addColorStop(0.55, "rgba(28, 42, 36, 0.3)");
  g.addColorStop(1, "rgba(28, 42, 36, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
};

/** Helper: recessed dim amber or dark boarded window with perspective skew */
const drawMedievalWindow = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  lit: boolean,
  skewY = 0,
  arched = false,
  boarded = false,
): void => {
  ctx.save();
  ctx.translate(x, y);
  if (skewY !== 0) ctx.transform(1, skewY, 0, 1, 0, 0);

  if (lit) {
    const spill = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, Math.max(w, h) * 1.25);
    spill.addColorStop(0, "rgba(232, 156, 62, 0.34)");
    spill.addColorStop(1, "rgba(180, 92, 26, 0)");
    ctx.fillStyle = spill;
    ctx.fillRect(-w * 0.8, -h * 0.8, w * 2.6, h * 2.6);
  }

  const shape = () => {
    ctx.beginPath();
    if (arched) {
      ctx.moveTo(0, h);
      ctx.lineTo(0, w * 0.5);
      ctx.arc(w * 0.5, w * 0.5, w * 0.5, Math.PI, 0);
      ctx.lineTo(w, h);
      ctx.closePath();
    } else {
      ctx.roundRect(0, 0, w, h, 1.5);
    }
  };

  shape();
  if (lit) {
    const wg = ctx.createLinearGradient(0, 0, 0, h);
    wg.addColorStop(0, "#f0b95c");
    wg.addColorStop(0.65, "#c9742a");
    wg.addColorStop(1, "#7a3b18");
    ctx.fillStyle = wg;
  } else {
    ctx.fillStyle = "#0e1018";
  }
  ctx.fill();

  // Mullions
  ctx.strokeStyle = "#18141c";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 1);
  ctx.lineTo(w * 0.5, h - 1);
  ctx.moveTo(1, h * 0.52);
  ctx.lineTo(w - 1, h * 0.52);
  ctx.stroke();

  shape();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.3;
  ctx.stroke();

  // Crooked wooden planks nailed across boarded window
  if (boarded) {
    ctx.fillStyle = "#3e3028";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    for (const [by, rot] of [
      [h * 0.25, -0.14],
      [h * 0.68, 0.1],
    ]) {
      ctx.save();
      ctx.translate(w * 0.5, by);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.roundRect(-w * 0.65, -3, w * 1.3, 6, 1);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Sill ledge
  ctx.fillStyle = "#3c3b45";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-2.5, h - 1, w + 5, 4, 1);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

/** Helper: heavy worn oak door with rusted iron strapwork & recessed shadow */
const drawWornDoor = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  arched: boolean,
  skewY = 0,
): void => {
  ctx.save();
  ctx.translate(x, y);
  if (skewY !== 0) ctx.transform(1, skewY, 0, 1, 0, 0);

  // Recessed shadow frame
  const shape = (ox = 0, oy = 0, dw = w, dh = h) => {
    ctx.beginPath();
    if (arched) {
      ctx.moveTo(ox, oy + dh);
      ctx.lineTo(ox, oy + dw * 0.48);
      ctx.arc(ox + dw * 0.5, oy + dw * 0.48, dw * 0.5, Math.PI, 0);
      ctx.lineTo(ox + dw, oy + dh);
      ctx.closePath();
    } else {
      ctx.roundRect(ox, oy, dw, dh, 2);
    }
  };

  shape(-2.5, -2.5, w + 5, h + 3);
  ctx.fillStyle = "#16141a";
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();

  shape();
  const dg = ctx.createLinearGradient(0, 0, w, 0);
  dg.addColorStop(0, "#4a3629");
  dg.addColorStop(0.55, "#36271e");
  dg.addColorStop(1, "#221914");
  ctx.fillStyle = dg;
  ctx.fill();

  // Plank grooves
  ctx.strokeStyle = "rgba(10, 8, 14, 0.72)";
  ctx.lineWidth = 1.3;
  for (const f of [0.28, 0.54, 0.78]) {
    ctx.beginPath();
    ctx.moveTo(w * f, 4);
    ctx.lineTo(w * f, h);
    ctx.stroke();
  }

  // Rusted iron strap hinges
  ctx.fillStyle = "#523229";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  for (const hy of [h * 0.34, h * 0.7]) {
    ctx.fillRect(1, hy, w * 0.58, 3.5);
    ctx.strokeRect(1, hy, w * 0.58, 3.5);
  }
  // Iron ring pull
  ctx.strokeStyle = "#8a6842";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(w * 0.78, h * 0.58, 3, 0, Math.PI * 2);
  ctx.stroke();

  shape();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();
};

const drawWeatheredBarrel = (ctx: CanvasRenderingContext2D, cx: number, cy: number, s = 1): void => {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = "rgba(6, 8, 14, 0.55)";
  ctx.beginPath();
  ctx.ellipse(2, 7, 11, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#4d3829";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-9, -13, 18, 20, 5);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#2b252b";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-8.5, -7);
  ctx.lineTo(8.5, -7);
  ctx.moveTo(-8.5, 1);
  ctx.lineTo(8.5, 1);
  ctx.stroke();

  ctx.fillStyle = "#624835";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, -12, 8, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

// ===== #1 TOP-LEFT: 2.5D SWAYBACK TAVERN (overhanging jetty, sagging roof ridge, missing tiles, dangling sign) =====

export const createSwaybackTavernTexture = (): Texture =>
  bakeCanvasTexture(280, 250, 2, (ctx) => {
    const ox = 136;
    const baseY = 216;

    // Ground cast shadow
    ctx.fillStyle = "rgba(6, 8, 14, 0.6)";
    ctx.beginPath();
    ctx.ellipse(ox + 6, baseY + 4, 112, 26, 0.05, 0, Math.PI * 2);
    ctx.fill();

    // --- LOWER STOREY (2.5D angled: left shaded side wall + right front gable wall) ---
    // Left side wall (receding up-left)
    tracePoly(ctx, [
      [ox - 84, baseY - 22],
      [ox - 2, baseY + 6],
      [ox - 2, baseY - 56],
      [ox - 84, baseY - 82],
    ]);
    const leftLowGrad = ctx.createLinearGradient(ox - 84, baseY - 82, ox - 2, baseY + 6);
    leftLowGrad.addColorStop(0, "#5c5c66");
    leftLowGrad.addColorStop(1, "#3d404c");
    ctx.fillStyle = leftLowGrad;
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawWallRot(ctx, ox - 84, baseY - 36, 84, 46);
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Front-right wall (facing plaza)
    tracePoly(ctx, [
      [ox - 2, baseY + 6],
      [ox + 78, baseY - 20],
      [ox + 78, baseY - 80],
      [ox - 2, baseY - 56],
    ]);
    const rightLowGrad = ctx.createLinearGradient(ox - 2, baseY - 56, ox + 78, baseY - 20);
    rightLowGrad.addColorStop(0, "#757274");
    rightLowGrad.addColorStop(1, "#4e4f59");
    ctx.fillStyle = rightLowGrad;
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawWallRot(ctx, ox - 2, baseY - 34, 82, 44);
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Heavy lower timber framing posts & diagonal brace
    ctx.strokeStyle = "#29211f";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(ox - 2, baseY + 6);
    ctx.lineTo(ox - 2, baseY - 56);
    ctx.moveTo(ox - 45, baseY - 9);
    ctx.lineTo(ox - 45, baseY - 70);
    ctx.moveTo(ox + 36, baseY - 6);
    ctx.lineTo(ox + 36, baseY - 68);
    ctx.stroke();

    // Two dim warm amber downstairs windows + off-center arched oak door on right wall!
    drawMedievalWindow(ctx, ox - 68, baseY - 60, 22, 22, true, 0.3);
    drawMedievalWindow(ctx, ox + 6, baseY - 46, 22, 22, true, -0.3);
    drawWornDoor(ctx, ox + 42, baseY - 54, 24, 44, true, -0.3);

    // --- JETTY UNDERSIDE SHADOW + CROOKED TIMBER CORBEL BRACKETS ---
    ctx.fillStyle = "rgba(8, 10, 16, 0.65)";
    tracePoly(ctx, [
      [ox - 92, baseY - 78],
      [ox - 2, baseY - 48],
      [ox + 86, baseY - 74],
      [ox + 78, baseY - 82],
      [ox - 2, baseY - 58],
      [ox - 84, baseY - 84],
    ]);
    ctx.fill();

    // Crooked brackets supporting upper overhang
    ctx.strokeStyle = "#241c1a";
    ctx.lineWidth = 4.5;
    for (const [bx, by, dx] of [
      [ox - 72, baseY - 74, -7],
      [ox - 34, baseY - 62, -6],
      [ox + 26, baseY - 60, 5],
      [ox + 68, baseY - 74, 6],
    ]) {
      ctx.beginPath();
      ctx.moveTo(bx, by + 12);
      ctx.lineTo(bx + dx, by - 3);
      ctx.stroke();
    }

    // --- OVERHANGING UPPER STOREY (wider timber jetty!) ---
    // Upper left wall
    tracePoly(ctx, [
      [ox - 92, baseY - 82],
      [ox - 2, baseY - 54],
      [ox - 2, baseY - 114],
      [ox - 92, baseY - 140],
    ]);
    ctx.fillStyle = "#545866";
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Upper front-right gable wall
    tracePoly(ctx, [
      [ox - 2, baseY - 54],
      [ox + 86, baseY - 80],
      [ox + 86, baseY - 138],
      [ox + 42, baseY - 196],
      [ox - 2, baseY - 114],
    ]);
    const gableGrad = ctx.createLinearGradient(ox - 2, baseY - 196, ox + 86, baseY - 54);
    gableGrad.addColorStop(0, "#7c7b82");
    gableGrad.addColorStop(0.6, "#60626e");
    gableGrad.addColorStop(1, "#454856");
    ctx.fillStyle = gableGrad;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Irregular crooked half-timbering + cracked plaster on upper storey!
    ctx.strokeStyle = "#241d1c";
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    ctx.moveTo(ox - 92, baseY - 82);
    ctx.lineTo(ox - 2, baseY - 54);
    ctx.lineTo(ox + 86, baseY - 80);
    ctx.moveTo(ox - 2, baseY - 54);
    ctx.lineTo(ox - 2, baseY - 114);
    ctx.moveTo(ox - 48, baseY - 68);
    ctx.lineTo(ox - 46, baseY - 128);
    ctx.moveTo(ox + 42, baseY - 67);
    ctx.lineTo(ox + 42, baseY - 194);
    ctx.moveTo(ox + 2, baseY - 112);
    ctx.lineTo(ox + 84, baseY - 136);
    // Crooked diagonal Tudor braces
    ctx.moveTo(ox + 42, baseY - 190);
    ctx.lineTo(ox + 16, baseY - 120);
    ctx.moveTo(ox + 42, baseY - 190);
    ctx.lineTo(ox + 68, baseY - 132);
    ctx.stroke();

    // Broken dark upper window (jagged panes!)
    drawMedievalWindow(ctx, ox - 70, baseY - 118, 22, 22, false, 0.3, false, false);
    drawMedievalWindow(ctx, ox + 30, baseY - 114, 24, 24, false, -0.28, false, false);

    // --- FAT LEANING FIELDSTONE CHIMNEY (~5° left tilt!) ---
    ctx.save();
    ctx.translate(ox - 74, baseY - 136);
    ctx.rotate(-0.085);
    ctx.fillStyle = "#485161";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-14, -74, 28, 78, 2);
    ctx.fill();
    ctx.stroke();
    // Chimney crown + dark soot stain
    ctx.fillStyle = "#5c687a";
    ctx.beginPath();
    ctx.roundRect(-18, -80, 36, 10, 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#9bb6d6";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-16, -79);
    ctx.lineTo(-16, -71);
    ctx.stroke();
    ctx.restore();

    // --- SAGGING SWAYBACK SLATE ROOF WITH MISSING TILES SHOWING BATTENS! ---
    ctx.beginPath();
    ctx.moveTo(ox - 104, baseY - 136); // left bottom eave
    ctx.quadraticCurveTo(ox - 52, baseY - 120, ox - 2, baseY - 106); // sagging front eave
    ctx.lineTo(ox + 44, baseY - 204); // front gable peak
    ctx.quadraticCurveTo(ox - 8, baseY - 196, ox - 56, baseY - 210); // SWAYBACK sagging top ridge!
    ctx.closePath();
    const roofGrad = ctx.createLinearGradient(ox - 96, baseY - 210, ox + 30, baseY - 110);
    roofGrad.addColorStop(0, "#415269");
    roofGrad.addColorStop(0.55, "#2d384a");
    roofGrad.addColorStop(1, "#1e2634");
    ctx.fillStyle = roofGrad;
    ctx.fill();

    // Shingle courses + torn hole exposing dark wood roof battens!
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(10, 12, 20, 0.62)";
    ctx.lineWidth = 1.6;
    for (let r = 1; r <= 6; r += 1) {
      const t = r / 7;
      const yL = lerp(baseY - 208, baseY - 136, t);
      const yR = lerp(baseY - 200, baseY - 106, t);
      ctx.beginPath();
      ctx.moveTo(lerp(ox - 56, ox - 104, t), yL);
      ctx.quadraticCurveTo(ox - 30, lerp(baseY - 196, baseY - 122, t), lerp(ox + 44, ox - 2, t), yR);
      ctx.stroke();
    }
    // Torn roof hole revealing dark rafters/battens
    ctx.fillStyle = "#12131c";
    ctx.beginPath();
    ctx.roundRect(ox - 46, baseY - 186, 32, 24, 3);
    ctx.fill();
    ctx.strokeStyle = "#4d3a2c";
    ctx.lineWidth = 2.4;
    for (let rx = -40; rx <= -18; rx += 7) {
      ctx.beginPath();
      ctx.moveTo(ox + rx, baseY - 186);
      ctx.lineTo(ox + rx - 4, baseY - 162);
      ctx.stroke();
    }
    // Crisp cool moonlight rim along upper-left ridge & eave!
    ctx.strokeStyle = "#a3bddb";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(ox - 102, baseY - 137);
    ctx.lineTo(ox - 56, baseY - 208);
    ctx.quadraticCurveTo(ox - 8, baseY - 195, ox + 42, baseY - 203);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Right roof gable bargeboard overhang
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(ox - 6, baseY - 106);
    ctx.lineTo(ox + 44, baseY - 204);
    ctx.lineTo(ox + 96, baseY - 134);
    ctx.stroke();
    ctx.strokeStyle = "#3a4557";
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Crooked dangling tavern sign hanging from ONE rusted chain on right bracket!
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(ox + 84, baseY - 116);
    ctx.lineTo(ox + 114, baseY - 116);
    ctx.moveTo(ox + 84, baseY - 104);
    ctx.lineTo(ox + 100, baseY - 116);
    ctx.stroke();
    // Single chain + crooked hanging board
    ctx.strokeStyle = "#665852";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ox + 104, baseY - 116);
    ctx.lineTo(ox + 105, baseY - 102);
    ctx.stroke();
    ctx.save();
    ctx.translate(ox + 105, baseY - 100);
    ctx.rotate(0.18);
    ctx.fillStyle = "#48372c";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-10, 0, 22, 20, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#c9a356";
    ctx.beginPath();
    ctx.arc(1, 10, 4.5, 0.3, Math.PI * 1.8);
    ctx.fill();
    ctx.restore();

    // Weathered barrels outside tavern door
    drawWeatheredBarrel(ctx, ox + 22, baseY - 4, 0.92);
    drawWeatheredBarrel(ctx, ox + 78, baseY - 22, 0.85);
  });

// ===== #2 TOP-RIGHT: 2.5D LEANING CRACKED-STONE CHAPEL (off-center leaning belfry, ivy, grave cross) =====

export const createLeaningChapelTexture = (): Texture =>
  bakeCanvasTexture(260, 298, 2, (ctx) => {
    const ox = 120;
    const baseY = 264;

    // Shadow
    ctx.fillStyle = "rgba(6, 8, 14, 0.6)";
    ctx.beginPath();
    ctx.ellipse(ox + 10, baseY + 4, 102, 24, -0.04, 0, Math.PI * 2);
    ctx.fill();

    // --- OFF-CENTER LEANING BELFRY TOWER (~4° right lean, broken spire cap!) ---
    ctx.save();
    ctx.translate(ox + 34, baseY - 118);
    ctx.rotate(0.068);
    // Belfry stone shaft (front + shaded right side)
    tracePoly(ctx, [
      [-26, 26],
      [6, 36],
      [6, -42],
      [-26, -50],
    ]);
    ctx.fillStyle = "#5c687a";
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    tracePoly(ctx, [
      [6, 36],
      [34, 24],
      [34, -52],
      [6, -42],
    ]);
    ctx.fillStyle = "#3c4557";
    ctx.fill();
    ctx.stroke();

    // Dark arched belfry opening + tilted iron bell inside!
    drawMedievalWindow(ctx, -18, -32, 16, 24, false, 0.24, true);
    ctx.fillStyle = "#262630";
    ctx.save();
    ctx.translate(-10, -18);
    ctx.rotate(0.16);
    ctx.beginPath();
    ctx.arc(0, -3, 5, Math.PI, 0);
    ctx.lineTo(6.5, 5);
    ctx.lineTo(-6.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Broken jagged crooked belfry spire cap!
    tracePoly(ctx, [
      [-32, -48],
      [6, -38],
      [40, -52],
      [14, -92],
      [2, -84], // missing jagged notch on spire!
      [-6, -98],
    ]);
    ctx.fillStyle = "#2a3547";
    ctx.fill();
    ctx.strokeStyle = "#9db8d6";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-30, -49);
    ctx.lineTo(-6, -97);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    tracePoly(ctx, [
      [-32, -48],
      [6, -38],
      [40, -52],
      [14, -92],
      [2, -84],
      [-6, -98],
    ]);
    ctx.stroke();
    ctx.restore();

    // --- 2.5D CHAPEL NAVE (front stone gable facing bottom-left + recessed shadowed right wall) ---
    // Right nave wall (deep shadow)
    tracePoly(ctx, [
      [ox + 8, baseY + 6],
      [ox + 88, baseY - 22],
      [ox + 88, baseY - 94],
      [ox + 8, baseY - 68],
    ]);
    ctx.fillStyle = "#3a4354";
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawWallRot(ctx, ox + 8, baseY - 38, 82, 48);
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Boarded side window on right wall
    drawMedievalWindow(ctx, ox + 42, baseY - 64, 22, 24, false, -0.32, false, true);

    // Front ashlar stone gable wall (moonlit cool slate stone!)
    tracePoly(ctx, [
      [ox - 76, baseY - 20],
      [ox + 8, baseY + 6],
      [ox + 8, baseY - 68],
      [ox - 34, baseY - 144],
      [ox - 76, baseY - 94],
    ]);
    const frontGrad = ctx.createLinearGradient(ox - 76, baseY - 144, ox + 8, baseY + 6);
    frontGrad.addColorStop(0, "#7c889c");
    frontGrad.addColorStop(0.55, "#5c6678");
    frontGrad.addColorStop(1, "#414a5c");
    ctx.fillStyle = frontGrad;
    ctx.fill();

    // Weathered ashlar stone courses + diagonal masonry crack + creeping dark ivy!
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(18, 22, 32, 0.42)";
    ctx.lineWidth = 1.4;
    for (const [bx, by, bw, bh] of [
      [-70, -76, 22, 10],
      [-26, -86, 24, 10],
      [-68, -42, 18, 10],
      [-14, -32, 20, 10],
      [-48, -112, 22, 10],
    ]) {
      ctx.strokeRect(ox + bx, baseY + by, bw, bh);
    }
    // Jagged diagonal wall crack!
    ctx.strokeStyle = "#10141e";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(ox - 64, baseY - 82);
    ctx.lineTo(ox - 54, baseY - 68);
    ctx.lineTo(ox - 58, baseY - 56);
    ctx.lineTo(ox - 48, baseY - 42);
    ctx.stroke();
    drawWallRot(ctx, ox - 76, baseY - 32, 86, 40);
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Heavy arched chapel oak door + ONE glowing amber lancet window above it!
    drawWornDoor(ctx, ox - 50, baseY - 64, 34, 54, true, 0.28);
    drawMedievalWindow(ctx, ox - 42, baseY - 118, 18, 28, true, 0.24, true);

    // Nave slate roof receding back-right
    tracePoly(ctx, [
      [ox - 34, baseY - 150],
      [ox + 48, baseY - 170],
      [ox + 98, baseY - 94],
      [ox + 12, baseY - 64],
    ]);
    const rGrad = ctx.createLinearGradient(ox - 34, baseY - 170, ox + 98, baseY - 64);
    rGrad.addColorStop(0, "#43536b");
    rGrad.addColorStop(1, "#232c3d");
    ctx.fillStyle = rGrad;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Front gable overhanging stone-slate bargeboard + silver moonlight rim!
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(ox - 84, baseY - 90);
    ctx.lineTo(ox - 34, baseY - 150);
    ctx.lineTo(ox + 16, baseY - 64);
    ctx.stroke();
    ctx.strokeStyle = "#9ab5d4";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(ox - 84, baseY - 91);
    ctx.lineTo(ox - 34, baseY - 151);
    ctx.stroke();

    // Creeping dark ivy vines clinging to right corner & base
    ctx.fillStyle = "#22362d";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    for (const [ix, iy, ir] of [
      [8, -52, 8],
      [14, -38, 10],
      [6, -24, 9],
      [20, -18, 8],
      [12, -8, 10],
      [30, -28, 7],
    ]) {
      ctx.beginPath();
      ctx.arc(ox + ix, baseY + iy, ir, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Tilted weathered stone grave cross planted in front-right!
    ctx.save();
    ctx.translate(ox + 34, baseY + 14);
    ctx.rotate(0.18);
    ctx.fillStyle = "#566070";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-4, -32, 8, 34, 1);
    ctx.roundRect(-12, -24, 24, 7, 1);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });

// ===== #3 LEFT-MID: 2.5D SLUMPED THATCHED PEASANT HUT (rotting shaggy thatch dome, exposed sticks, lean-to porch) =====

export const createSlumpedHutTexture = (): Texture =>
  bakeCanvasTexture(228, 206, 2, (ctx) => {
    const ox = 104;
    const baseY = 178;

    ctx.fillStyle = "rgba(6, 8, 14, 0.58)";
    ctx.beginPath();
    ctx.ellipse(ox + 8, baseY + 5, 92, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cylindrical curved wattle-and-daub lower mud wall!
    ctx.beginPath();
    ctx.moveTo(ox - 68, baseY - 4);
    ctx.lineTo(ox - 66, baseY - 68);
    ctx.lineTo(ox + 58, baseY - 68);
    ctx.lineTo(ox + 60, baseY - 4);
    ctx.quadraticCurveTo(ox - 4, baseY + 14, ox - 68, baseY - 4);
    ctx.closePath();
    const mudGrad = ctx.createLinearGradient(ox - 68, baseY - 68, ox + 60, baseY);
    mudGrad.addColorStop(0, "#746e64");
    mudGrad.addColorStop(0.55, "#59554f");
    mudGrad.addColorStop(1, "#3b3a3c");
    ctx.fillStyle = mudGrad;
    ctx.fill();

    // Crumbling daub patch showing dark exposed woven horizontal wattle sticks!
    ctx.save();
    ctx.clip();
    drawWallRot(ctx, ox - 70, baseY - 24, 134, 34);
    ctx.fillStyle = "#261f1b";
    ctx.beginPath();
    ctx.ellipse(ox - 24, baseY - 22, 24, 15, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#5c4a3a";
    ctx.lineWidth = 2;
    for (let wy = -32; wy <= -12; wy += 5) {
      ctx.beginPath();
      ctx.moveTo(ox - 46, baseY + wy);
      ctx.lineTo(ox - 2, baseY + wy + 2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Tiny window with one shutter dangling crookedly off a single hinge!
    drawMedievalWindow(ctx, ox - 52, baseY - 52, 16, 16, false, 0);
    ctx.save();
    ctx.translate(ox - 35, baseY - 50);
    ctx.rotate(0.45);
    ctx.fillStyle = "#3f3229";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.fillRect(0, 0, 8, 16);
    ctx.strokeRect(0, 0, 8, 16);
    ctx.restore();

    // --- CROOKED TWO-POLE LEAN-TO PORCH + STUBBY DOOR ON RIGHT SIDE ---
    drawWornDoor(ctx, ox + 22, baseY - 46, 26, 44, false, 0.14);

    // Porch shadow + two crooked timber poles
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(ox + 44, baseY + 6);
    ctx.lineTo(ox + 48, baseY - 40);
    ctx.moveTo(ox + 82, baseY - 4);
    ctx.lineTo(ox + 78, baseY - 48);
    ctx.stroke();
    ctx.strokeStyle = "#48382c";
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Slanted plank porch roof
    tracePoly(ctx, [
      [ox + 18, baseY - 64],
      [ox + 56, baseY - 76],
      [ox + 92, baseY - 48],
      [ox + 44, baseY - 38],
    ]);
    ctx.fillStyle = "#434957";
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // --- SHAGGY, LOPSIDED ROTTING THATCH DOME ROOF (reaches low!) ---
    const thatchPath = () => {
      ctx.beginPath();
      ctx.moveTo(ox - 84, baseY - 56);
      ctx.bezierCurveTo(ox - 86, baseY - 122, ox - 44, baseY - 154, ox - 4, baseY - 160);
      ctx.bezierCurveTo(ox + 42, baseY - 152, ox + 74, baseY - 114, ox + 74, baseY - 58);
      // Shaggy jagged overhanging thatch skirt!
      ctx.lineTo(ox + 56, baseY - 52);
      ctx.lineTo(ox + 42, baseY - 60);
      ctx.lineTo(ox + 22, baseY - 48);
      ctx.lineTo(ox + 4, baseY - 56);
      ctx.lineTo(ox - 18, baseY - 46);
      ctx.lineTo(ox - 38, baseY - 55);
      ctx.lineTo(ox - 58, baseY - 46);
      ctx.lineTo(ox - 74, baseY - 56);
      ctx.closePath();
    };

    thatchPath();
    const tGrad = ctx.createLinearGradient(ox - 80, baseY - 160, ox + 64, baseY - 50);
    tGrad.addColorStop(0, "#6c675b");
    tGrad.addColorStop(0.5, "#504c45");
    tGrad.addColorStop(1, "#323134");
    ctx.fillStyle = tGrad;
    ctx.fill();

    // Thatch straw striations + dark rot patch + silver moonlight highlight
    ctx.save();
    thatchPath();
    ctx.clip();
    // Dark rotten damp patch
    ctx.fillStyle = "rgba(22, 30, 26, 0.52)";
    ctx.beginPath();
    ctx.ellipse(ox + 24, baseY - 94, 24, 16, 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(18, 16, 20, 0.45)";
    ctx.lineWidth = 1.6;
    for (let i = -6; i <= 6; i += 1) {
      ctx.beginPath();
      ctx.moveTo(ox - 4 + i * 3, baseY - 156);
      ctx.quadraticCurveTo(ox - 4 + i * 10, baseY - 108, ox - 4 + i * 13, baseY - 48);
      ctx.stroke();
    }
    // Silver moonlit left crown rim
    ctx.strokeStyle = "#a3bad4";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(ox - 80, baseY - 62);
    ctx.bezierCurveTo(ox - 82, baseY - 118, ox - 42, baseY - 150, ox - 4, baseY - 158);
    ctx.stroke();
    ctx.restore();

    thatchPath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Tied straw tuft crown knot at top of dome
    ctx.fillStyle = "#5c574d";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ox - 12, baseY - 158);
    ctx.lineTo(ox - 16, baseY - 172);
    ctx.lineTo(ox - 4, baseY - 166);
    ctx.lineTo(ox + 6, baseY - 174);
    ctx.lineTo(ox + 4, baseY - 158);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

// ===== #4 BOTTOM-LEFT: 2.5D SQUAT ROUGH-STONE MASON'S HOVEL (collapsed roof corner, sunken steps, millstone) =====

export const createMasonHovelTexture = (): Texture =>
  bakeCanvasTexture(262, 206, 2, (ctx) => {
    const ox = 128;
    const baseY = 176;

    ctx.fillStyle = "rgba(6, 8, 14, 0.58)";
    ctx.beginPath();
    ctx.ellipse(ox + 4, baseY + 6, 108, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // --- 2.5D ROUGH UNCOURSED FIELDSTONE WALLS ---
    // Left angled stone wall
    tracePoly(ctx, [
      [ox - 84, baseY - 18],
      [ox - 12, baseY + 8],
      [ox - 12, baseY - 58],
      [ox - 84, baseY - 82],
    ]);
    ctx.fillStyle = "#485161";
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawWallRot(ctx, ox - 86, baseY - 28, 76, 40);
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Front rough-stone facade
    tracePoly(ctx, [
      [ox - 12, baseY + 8],
      [ox + 82, baseY - 20],
      [ox + 82, baseY - 78],
      [ox - 12, baseY - 58],
    ]);
    const fGrad = ctx.createLinearGradient(ox - 12, baseY - 58, ox + 82, baseY - 20);
    fGrad.addColorStop(0, "#687285");
    fGrad.addColorStop(1, "#454e5e");
    ctx.fillStyle = fGrad;
    ctx.fill();

    // Irregular fieldstone boulder joints
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(14, 16, 24, 0.55)";
    ctx.lineWidth = 1.6;
    for (const [bx, by, bw, bh] of [
      [-6, -46, 24, 12],
      [22, -52, 22, 13],
      [48, -58, 26, 12],
      [-4, -28, 18, 13],
      [52, -38, 24, 13],
      [-8, -12, 20, 12],
    ]) {
      ctx.beginPath();
      ctx.roundRect(ox + bx, baseY + by, bw, bh, 3);
      ctx.stroke();
    }
    drawWallRot(ctx, ox - 12, baseY - 26, 96, 38);
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Recessed cellar door + worn stone steps descending into threshold!
    drawWornDoor(ctx, ox + 16, baseY - 48, 28, 44, false, -0.26);
    for (let s = 0; s < 3; s += 1) {
      const sy = baseY - 4 + s * 5;
      const sx = ox + 14 + s * 3;
      ctx.fillStyle = s % 2 === 0 ? "#667080" : "#515b6b";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      tracePoly(ctx, [
        [sx, sy],
        [sx + 32, sy - 9],
        [sx + 36, sy - 4],
        [sx + 4, sy + 5],
      ]);
      ctx.fill();
      ctx.stroke();
    }

    // One tiny deep-set dim amber window on left wall
    drawMedievalWindow(ctx, ox - 60, baseY - 56, 18, 18, true, 0.3);

    // Squat soot-stained stone chimney at top-left
    ctx.fillStyle = "#485161";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(ox - 74, baseY - 126, 26, 46, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#5c687a";
    ctx.beginPath();
    ctx.roundRect(ox - 78, baseY - 132, 34, 9, 2);
    ctx.fill();
    ctx.stroke();

    // --- SINGLE-PITCH SLAB ROOF WITH COLLAPSED RIGHT CORNER EXPOSING RAFTERS! ---
    const roofPath = () => {
      ctx.beginPath();
      ctx.moveTo(ox - 94, baseY - 82);
      ctx.lineTo(ox - 12, baseY - 52);
      ctx.lineTo(ox + 92, baseY - 78);
      ctx.lineTo(ox + 68, baseY - 96); // jagged collapsed corner!
      ctx.lineTo(ox + 56, baseY - 90);
      ctx.lineTo(ox + 34, baseY - 116);
      ctx.lineTo(ox - 18, baseY - 126);
      ctx.closePath();
    };
    roofPath();
    const rfGrad = ctx.createLinearGradient(ox - 94, baseY - 126, ox + 90, baseY - 52);
    rfGrad.addColorStop(0, "#4a596e");
    rfGrad.addColorStop(0.55, "#323d4f");
    rfGrad.addColorStop(1, "#212936");
    ctx.fillStyle = rfGrad;
    ctx.fill();

    // Heavy flagstone roof slabs + exposed broken rafters in collapsed gap!
    ctx.save();
    roofPath();
    ctx.clip();
    ctx.strokeStyle = "rgba(10, 12, 18, 0.65)";
    ctx.lineWidth = 1.8;
    for (let r = 1; r <= 4; r += 1) {
      const t = r / 5;
      ctx.beginPath();
      ctx.moveTo(lerp(ox - 18, ox - 94, t), lerp(baseY - 126, baseY - 82, t));
      ctx.lineTo(lerp(ox + 56, ox - 12, t), lerp(baseY - 102, baseY - 52, t));
      ctx.stroke();
    }
    ctx.strokeStyle = "#a3bddb";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(ox - 92, baseY - 82);
    ctx.lineTo(ox - 18, baseY - 125);
    ctx.stroke();
    ctx.restore();

    roofPath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Jagged broken rafters sticking out of collapsed corner!
    ctx.strokeStyle = "#3b2c22";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(ox + 48, baseY - 102);
    ctx.lineTo(ox + 72, baseY - 86);
    ctx.moveTo(ox + 58, baseY - 94);
    ctx.lineTo(ox + 78, baseY - 80);
    ctx.stroke();

    // Cracked broken millstone leaning against left wall!
    ctx.save();
    ctx.translate(ox - 40, baseY + 2);
    ctx.fillStyle = "#626d7e";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 19, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#161a24";
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.5, 5.5, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Stacked rough-cut stone mason blocks outside right!
    for (const [sx, sy] of [
      [ox + 68, baseY - 8],
      [ox + 84, baseY - 14],
      [ox + 74, baseY - 22],
    ]) {
      ctx.fillStyle = "#5c6678";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx, sy, 20, 13, 2);
      ctx.fill();
      ctx.stroke();
    }
  });

// ===== #5 BOTTOM-RIGHT: 2.5D OPEN-FRONT BLACKSMITH FORGE LEAN-TO (slanted roof on 3 crooked posts, glowing brick forge, anvil on stump) =====

export const createBlacksmithLeanToTexture = (): Texture =>
  bakeCanvasTexture(266, 224, 2, (ctx) => {
    const ox = 132;
    const baseY = 192;

    // Ground shadow
    ctx.fillStyle = "rgba(6, 8, 14, 0.62)";
    ctx.beginPath();
    ctx.ellipse(ox, baseY + 6, 108, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    // --- TALL CROOKED SOOTY BRICK CHIMNEY AT BACK-RIGHT ---
    ctx.save();
    ctx.translate(ox + 54, baseY - 88);
    ctx.rotate(0.055);
    ctx.fillStyle = "#484552";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-16, -84, 32, 94, 2);
    ctx.fill();
    ctx.stroke();
    // Brick cap + soot streak
    ctx.fillStyle = "#5c5766";
    ctx.beginPath();
    ctx.roundRect(-20, -90, 40, 10, 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // --- SHADOWED OPEN INTERIOR BACK WALL + GLOWING BRICK FORGE HEARTH ---
    // Back timber shed wall (recessed deep shadow!)
    tracePoly(ctx, [
      [ox - 68, baseY - 24],
      [ox + 58, baseY - 4],
      [ox + 58, baseY - 82],
      [ox - 68, baseY - 104],
    ]);
    ctx.fillStyle = "#1c1a24";
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Crumbling brick & stone forge hearth glowing hot orange!
    const fGlow = ctx.createRadialGradient(ox + 38, baseY - 26, 4, ox + 38, baseY - 26, 62);
    fGlow.addColorStop(0, "rgba(255, 168, 62, 0.55)");
    fGlow.addColorStop(0.55, "rgba(218, 88, 26, 0.2)");
    fGlow.addColorStop(1, "rgba(218, 88, 26, 0)");
    ctx.fillStyle = fGlow;
    ctx.fillRect(ox - 24, baseY - 88, 124, 104);

    // Brick forge base & arched firebox
    ctx.fillStyle = "#4d4145";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(ox + 6, baseY - 58, 68, 58, 3);
    ctx.fill();
    ctx.stroke();

    // Glowing furnace arch mouth
    ctx.beginPath();
    ctx.moveTo(ox + 18, baseY - 14);
    ctx.lineTo(ox + 18, baseY - 34);
    ctx.arc(ox + 40, baseY - 34, 22, Math.PI, 0);
    ctx.lineTo(ox + 62, baseY - 14);
    ctx.closePath();
    const fireGrad = ctx.createRadialGradient(ox + 40, baseY - 22, 3, ox + 40, baseY - 22, 26);
    fireGrad.addColorStop(0, "#fff2a6");
    fireGrad.addColorStop(0.45, "#ff9930");
    fireGrad.addColorStop(0.85, "#b83616");
    fireGrad.addColorStop(1, "#33120e");
    ctx.fillStyle = fireGrad;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // --- ANVIL ON CHOPPED TREE STUMP INSIDE OPEN SHED ---
    ctx.fillStyle = "#46352a";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(ox - 40, baseY - 18, 24, 20, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#3a4252";
    ctx.beginPath();
    ctx.moveTo(ox - 38, baseY - 18);
    ctx.lineTo(ox - 18, baseY - 18);
    ctx.lineTo(ox - 21, baseY - 25);
    ctx.lineTo(ox - 10, baseY - 31);
    ctx.lineTo(ox - 44, baseY - 31);
    ctx.lineTo(ox - 35, baseY - 25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hanging rusty tongs on inner beam
    ctx.strokeStyle = "#5c4a46";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ox - 54, baseY - 72);
    ctx.lineTo(ox - 54, baseY - 46);
    ctx.moveTo(ox - 46, baseY - 70);
    ctx.lineTo(ox - 46, baseY - 50);
    ctx.stroke();

    // --- 3 CROOKED OPEN TIMBER POSTS SUPPORTING SLANTED ROOF ---
    const drawPost = (x0: number, y0: number, x1: number, y1: number) => {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.strokeStyle = "#423329";
      ctx.lineWidth = 5.2;
      ctx.stroke();
    };
    drawPost(ox - 78, baseY - 4, ox - 82, baseY - 82);
    drawPost(ox - 2, baseY + 14, ox + 2, baseY - 64);
    drawPost(ox + 78, baseY - 2, ox + 76, baseY - 78);

    // --- SINGLE-PITCH SLANTED SHED ROOF (patched rough planks + bent riveted sheet-iron!) ---
    const roofPath = () => {
      ctx.beginPath();
      ctx.moveTo(ox - 96, baseY - 82);
      ctx.lineTo(ox + 4, baseY - 54);
      ctx.lineTo(ox + 94, baseY - 76);
      ctx.lineTo(ox + 58, baseY - 134);
      ctx.lineTo(ox - 38, baseY - 142);
      ctx.closePath();
    };
    roofPath();
    const rGrad = ctx.createLinearGradient(ox - 90, baseY - 142, ox + 86, baseY - 54);
    rGrad.addColorStop(0, "#4b5566");
    rGrad.addColorStop(0.55, "#363c4a");
    rGrad.addColorStop(1, "#252936");
    ctx.fillStyle = rGrad;
    ctx.fill();

    ctx.save();
    roofPath();
    ctx.clip();
    // Rough plank roof seams
    ctx.strokeStyle = "rgba(10, 12, 18, 0.65)";
    ctx.lineWidth = 1.8;
    for (let i = 1; i <= 7; i += 1) {
      const t = i / 8;
      ctx.beginPath();
      ctx.moveTo(lerp(ox - 38, ox + 58, t), lerp(baseY - 142, baseY - 134, t));
      ctx.lineTo(lerp(ox - 96, ox + 94, t), lerp(baseY - 82, baseY - 70, t));
      ctx.stroke();
    }
    // Two patched sheet-iron plates (one bent slightly!) catching moonlight
    ctx.fillStyle = "#62738a";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    tracePoly(ctx, [
      [ox - 42, baseY - 116],
      [ox - 8, baseY - 112],
      [ox - 16, baseY - 84],
      [ox - 54, baseY - 88],
    ]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#526075";
    tracePoly(ctx, [
      [ox + 6, baseY - 108],
      [ox + 38, baseY - 106],
      [ox + 30, baseY - 80],
      [ox - 2, baseY - 84],
    ]);
    ctx.fill();
    ctx.stroke();

    // Cool silver moonlight rim along top roof edge
    ctx.strokeStyle = "#a3bddb";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(ox - 94, baseY - 83);
    ctx.lineTo(ox - 38, baseY - 141);
    ctx.lineTo(ox + 56, baseY - 133);
    ctx.stroke();
    ctx.restore();

    roofPath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Quench water barrel outside right
    drawWeatheredBarrel(ctx, ox + 92, baseY - 8, 0.94);
  });
