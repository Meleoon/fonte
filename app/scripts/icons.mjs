// Dessine l'icône (disque de fonte) en PNG sans dépendance : iOS exige du PNG pour l'écran d'accueil.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };

function png(size) {
  const bg = [0x12, 0x13, 0x16], fg = [0xff, 0x6a, 0x2b], c = size / 2, raw = [];
  for (let y = 0; y < size; y++) {
    raw.push(0);
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - c, y + 0.5 - c) / size * 100; // rayon en unités du SVG (0..100)
      const ring = Math.abs(r - 34) <= 6, inner = Math.abs(r - 17) <= 2, hub = r <= 6;
      const col = ring || hub ? fg : inner ? bg.map((v, i) => Math.round(v + (fg[i] - v) * 0.55)) : bg;
      raw.push(...col);
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.from(raw))), chunk('IEND', Buffer.alloc(0))]);
}
for (const [name, s] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) writeFileSync(new URL('../public/' + name, import.meta.url), png(s));
