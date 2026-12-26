import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZE = 256;
const OUT_FILE = path.resolve('electron', 'icon.png');

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function roundedRectSignedDist(x, y, half, radius) {
  const qx = Math.abs(x) - (half - radius);
  const qy = Math.abs(y) - (half - radius);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - radius;
}

function samplePixel(px, py) {
  const cx = px - SIZE / 2;
  const cy = py - SIZE / 2;

  const bgDist = roundedRectSignedDist(cx, cy, 114, 48);
  if (bgDist > 0.5) return [0, 0, 0, 0];

  const t = Math.max(0, Math.min(1, (px + py) / (SIZE * 2)));
  let r = 240 - 28 * t;
  let g = 108 - 36 * t;
  let b = 56 - 26 * t;

  // Subtle top highlight rim
  if (py < 96 && bgDist > -5) {
    const rim = Math.max(0, 1 - Math.abs(bgDist + 2) / 3) * 0.25;
    r += (255 - r) * rim;
    g += (255 - g) * rim;
    b += (255 - b) * rim;
  }

  // Tilted hollow Roblox-inspired square (-15 deg)
  const angle = (15 * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rx = cx * cos - cy * sin;
  const ry = cx * sin + cy * cos;

  const outerDist = roundedRectSignedDist(rx, ry, 62, 6);
  const innerDist = roundedRectSignedDist(rx, ry, 21, 2);
  if (outerDist <= 0 && innerDist >= 0) {
    r = 250;
    g = 250;
    b = 252;
  }

  const alpha = bgDist <= -0.5 ? 255 : Math.round(255 * Math.max(0, Math.min(1, 0.5 - bgDist)));
  return [Math.round(r), Math.round(g), Math.round(b), alpha];
}

// Build raw PNG scanlines with 2x2 supersampling
const stride = SIZE * 4 + 1;
const raw = Buffer.alloc(stride * SIZE);
const offsets = [0.25, 0.75];

for (let y = 0; y < SIZE; y += 1) {
  const rowStart = y * stride;
  raw[rowStart] = 0; // filter type None
  for (let x = 0; x < SIZE; x += 1) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let sa = 0;
    for (const oy of offsets) {
      for (const ox of offsets) {
        const [r, g, b, a] = samplePixel(x + ox, y + oy);
        sr += r * (a / 255);
        sg += g * (a / 255);
        sb += b * (a / 255);
        sa += a;
      }
    }
    const alphaAvg = sa / 4;
    const idx = rowStart + 1 + x * 4;
    if (alphaAvg > 0) {
      raw[idx] = Math.min(255, Math.round(sr / (alphaAvg / 255) / 4));
      raw[idx + 1] = Math.min(255, Math.round(sg / (alphaAvg / 255) / 4));
      raw[idx + 2] = Math.min(255, Math.round(sb / (alphaAvg / 255) / 4));
      raw[idx + 3] = Math.min(255, Math.round(alphaAvg));
    }
  }
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  makeChunk('IHDR', ihdr),
  makeChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  makeChunk('IEND', Buffer.alloc(0)),
]);

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(OUT_FILE, png);
console.log(`Generated ${OUT_FILE} (${png.length} bytes)`);
