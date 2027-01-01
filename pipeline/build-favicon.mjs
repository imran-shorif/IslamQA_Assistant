// Builds the browser-tab icons from the official logo, cropped close to the mark so it stays legible at 16 px.
// Usage: node pipeline/build-favicon.mjs
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const SOURCE = 'public/official-logo.jpg'; // 2048 x 2048
const CROP = { left: 474, top: 474, width: 1100, height: 1100 };

const icon = async (size, rounded) => {
  const image = sharp(await sharp(SOURCE).extract(CROP).resize(size, size, { kernel: 'lanczos3' }).png().toBuffer());
  if (rounded) {
    const r = size * 0.2;
    image.composite([{ input: Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}"/></svg>`), blend: 'dest-in' }]);
  }
  return image.png({ compressionLevel: 9 }).toBuffer();
};

writeFileSync('public/favicon-48.png', await icon(48, true));
writeFileSync('public/favicon-192.png', await icon(192, true));
writeFileSync('public/apple-touch-icon.png', await icon(180, false)); // iOS rounds the corners itself

// favicon.ico holding PNG images, for browsers and crawlers that ask for it directly
const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map((s) => icon(s, true)));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
images.forEach((data, i) => {
  const at = 6 + 16 * i;
  header[at] = header[at + 1] = sizes[i];
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(data.length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += data.length;
});
writeFileSync('public/favicon.ico', Buffer.concat([header, ...images]));
