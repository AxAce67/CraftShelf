// Measures an icon so that it can stand on the shelf: its size, and how much empty space is under the picture.
import { inflateSync } from 'node:zlib';

/** { width, height, gap, white }, or null when it is not a PNG. gap is a share of the height; white: drawn on a white background. */
export function measure(buf) {
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  const width = buf.readUInt32BE(16), height = buf.readUInt32BE(20), depth = buf[24], color = buf[25];
  const size = { width, height, gap: 0, white: false }, channels = { 2: 3, 3: 1, 4: 2, 6: 4 }[color];
  if (!channels || depth !== 8 || buf[28] || !width || !height || width * height > 1 << 22) return size;
  const parts = []; let clear = null, colors = null;
  for (let at = 8; at + 12 <= buf.length;) {
    const n = buf.readUInt32BE(at), kind = buf.toString('latin1', at + 4, at + 8), data = buf.subarray(at + 8, at + 8 + n);
    if (kind === 'IDAT') parts.push(data); else if (kind === 'tRNS') clear = data; else if (kind === 'PLTE') colors = data; else if (kind === 'IEND') break;
    at += 12 + n;
  }
  const row = width * channels;
  let raw; try { raw = inflateSync(Buffer.concat(parts), { maxOutputLength: (row + 1) * height }); } catch { return size; }
  if (raw.length < (row + 1) * height) return size;
  const lines = [];
  for (let y = 0, before = new Uint8Array(row); y < height; y++) {
    const from = y * (row + 1), filter = raw[from], line = new Uint8Array(row);
    for (let x = 0; x < row; x++) {
      const a = x >= channels ? line[x - channels] : 0, b = before[x], c = x >= channels ? before[x - channels] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      line[x] = raw[from + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
    }
    lines.push(before = line);
  }
  const alpha = (x, y) => color === 2 ? 255 : color === 3 ? clear?.[lines[y][x]] ?? 255 : lines[y][x * channels + channels - 1];
  const white = (x, y) => {
    const l = lines[y], at = color === 3 ? l[x] * 3 : x * channels, from = color === 3 ? colors : l, rgb = color === 4 ? [from[at]] : [from[at], from[at + 1], from[at + 2]];
    return rgb.every(v => v >= 243);
  };
  if (color === 3 && !colors) return size;
  size.white = [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]].every(([x, y]) => alpha(x, y) > 250 && white(x, y));
  let last = height - 1;
  const empty = y => { for (let x = 0; x < width; x++) if (alpha(x, y) > 40 && !(size.white && white(x, y))) return false; return true; };
  while (last > 0 && empty(last)) last--;
  size.gap = (height - 1 - last) / height;
  return size;
}
