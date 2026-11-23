import { CanvasTexture, SRGBColorSpace } from 'three';

/**
 * Textures for the landing scene, drawn on canvases at runtime: no image downloads, and
 * the text is real (the demo shop's products and prices). Each returns a THREE texture.
 */

const FONT = "'IBM Plex Mono', ui-monospace, monospace";

function texture(canvas) {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** An 80mm receipt with a torn bottom edge (transparent below the zigzag). */
export function receiptTexture(lines, total) {
  const w = 512;
  const rowH = 34;
  const h = 210 + lines.length * rowH + 150;
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d');

  // Paper with a zigzag tear at the bottom.
  const tooth = 16;
  g.fillStyle = '#fbfbf8';
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(w, 0);
  g.lineTo(w, h - tooth);
  for (let x = w; x >= 0; x -= tooth) {
    g.lineTo(x - tooth / 2, h - (((w - x) / tooth) % 2 === 0 ? 0 : tooth));
  }
  g.lineTo(0, h - tooth);
  g.closePath();
  g.fill();

  g.fillStyle = '#1a1d1c';
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.font = `600 30px ${FONT}`;
  g.fillText('NORTHSIDE ELECTRONICS', w / 2, 58);
  g.font = `400 20px ${FONT}`;
  g.fillStyle = '#5b625f';
  g.fillText('214 Market Street, Springfield', w / 2, 96);
  g.fillText('INV-001802', w / 2, 126);

  const dash = (y) => {
    g.strokeStyle = '#9aa29e';
    g.setLineDash([8, 7]);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(32, y);
    g.lineTo(w - 32, y);
    g.stroke();
    g.setLineDash([]);
  };
  dash(160);

  g.font = `400 22px ${FONT}`;
  lines.forEach(([name, qty, price], i) => {
    const y = 196 + i * rowH;
    g.fillStyle = '#1a1d1c';
    g.textAlign = 'left';
    g.fillText(`${qty} x ${name}`.slice(0, 26), 32, y);
    g.textAlign = 'right';
    g.fillText(price, w - 32, y);
  });

  const yTotal = 196 + lines.length * rowH + 14;
  dash(yTotal - 10);
  g.font = `600 30px ${FONT}`;
  g.textAlign = 'left';
  g.fillText('TOTAL', 32, yTotal + 30);
  g.textAlign = 'right';
  g.fillText(total, w - 32, yTotal + 30);
  g.font = `400 20px ${FONT}`;
  g.fillStyle = '#5b625f';
  g.textAlign = 'center';
  g.fillText('Card  ·  Thank you', w / 2, yTotal + 80);

  return { texture: texture(c), aspect: h / w };
}

/** Deterministic pseudo-random bars, so each product's barcode stays the same. */
function bars(seed) {
  let s = seed;
  const next = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  return Array.from({ length: 34 }, () => 1 + Math.floor(next() * 3));
}

/** A product label: name, price and a barcode, for the front of a box. */
export function labelTexture({ name, price, code }, { paper = '#fbfbf8', ink = '#1a1d1c' } = {}) {
  const w = 512;
  const h = 360;
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d');
  g.fillStyle = paper;
  g.beginPath();
  g.roundRect(0, 0, w, h, 28);
  g.fill();

  g.fillStyle = ink;
  g.textBaseline = 'top';
  g.font = `600 36px ${FONT}`;
  g.fillText(name.slice(0, 22), 36, 34);
  g.font = `500 44px ${FONT}`;
  g.fillText(price, 36, 88);

  let x = 36;
  for (const [i, width] of bars(Number(code.slice(-6))).entries()) {
    if (i % 2 === 0) g.fillRect(x, 170, width * 4, 120);
    x += width * 4 + 3;
    if (x > w - 40) break;
  }
  g.font = `400 26px ${FONT}`;
  g.fillText(code, 36, 300);
  return texture(c);
}

/** The till's customer display: the running total, bright on dark. */
export function screenTexture(text, { bg = '#0c1210', fg = '#5fe0b0' } = {}) {
  const w = 512;
  const h = 256;
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.globalAlpha = 0.65;
  g.font = `400 34px ${FONT}`;
  g.textBaseline = 'middle';
  g.fillText('TOTAL', 40, 80);
  g.globalAlpha = 1;
  g.font = `600 86px ${FONT}`;
  g.textAlign = 'right';
  g.fillText(text, w - 40, 160);
  return texture(c);
}
