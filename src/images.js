// What a picture file is, read from its first bytes.
export const imageType = b => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg'
  : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : b.toString('latin1', 0, 4) === 'GIF8' ? 'image/gif' : null;

/** Width and height, or null when they cannot be read. */
export function imageSize(b) {
  try {
    switch (imageType(b)) {
      case 'image/png': return [b.readUInt32BE(16), b.readUInt32BE(20)];
      case 'image/gif': return [b.readUInt16LE(6), b.readUInt16LE(8)];
      case 'image/webp': {
        const kind = b.toString('latin1', 12, 16);
        if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
        if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, (n >>> 14 & 0x3fff) + 1]; }
        return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
      }
      case 'image/jpeg':
        for (let i = 2; b[i] === 0xff;) {
          if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
          i += 2 + b.readUInt16BE(i + 2);
        }
    }
  } catch { /* cut off or damaged */ }
  return null;
}
