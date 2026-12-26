import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.resolve('src-tauri', 'icons');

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

function samplePixel(px, py, size) {
  const scale = size / 256;
  const cx = (px - size / 2) / scale;
  const cy = (py - size / 2) / scale;

  const bgDist = roundedRectSignedDist(cx, cy, 114, 48);
  if (bgDist > 0.5) return [0, 0, 0, 0];

  const t = Math.max(0, Math.min(1, (px + py) / (size * 2)));
  let r = 240 - 28 * t;
  let g = 108 - 36 * t;
  let b = 56 - 26 * t;

  if (py / scale < 96 && bgDist > -5) {
    const rim = Math.max(0, 1 - Math.abs(bgDist + 2) / 3) * 0.25;
    r += (255 - r) * rim;
    g += (255 - g) * rim;
    b += (255 - b) * rim;
  }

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

function renderPng(size) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  const offsets = [0.25, 0.75];

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    for (let x = 0; x < size; x += 1) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      for (const oy of offsets) {
        for (const ox of offsets) {
          const [r, g, b, a] = samplePixel(x + ox, y + oy, size);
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
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = icon
  header.writeUInt16LE(entries.length, 4);

  const dir = Buffer.alloc(16 * entries.length);
  let offset = header.length + dir.length;

  entries.forEach((entry, i) => {
    const base = i * 16;
    dir[base] = entry.size >= 256 ? 0 : entry.size;
    dir[base + 1] = entry.size >= 256 ? 0 : entry.size;
    dir[base + 2] = 0;
    dir[base + 3] = 0;
    dir.writeUInt16LE(1, base + 4); // planes
    dir.writeUInt16LE(32, base + 6); // bpp
    dir.writeUInt32LE(entry.data.length, base + 8);
    dir.writeUInt32LE(offset, base + 12);
    offset += entry.data.length;
  });

  return Buffer.concat([header, dir, ...entries.map((e) => e.data)]);
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const png32 = renderPng(32);
const png128 = renderPng(128);
const png256 = renderPng(256);

fs.writeFileSync(path.join(OUT_DIR, '32x32.png'), png32);
fs.writeFileSync(path.join(OUT_DIR, '128x128.png'), png128);
fs.writeFileSync(path.join(OUT_DIR, 'icon.png'), png256);
fs.writeFileSync(
  path.join(OUT_DIR, 'icon.ico'),
  buildIco([
    { size: 32, data: png32 },
    { size: 128, data: png128 },
    { size: 256, data: png256 },
  ])
);

console.log(`Generated Tauri icons in ${OUT_DIR}`);
