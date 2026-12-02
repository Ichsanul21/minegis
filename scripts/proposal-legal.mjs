import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const out = 'proposal/assets/legal';
mkdirSync(out, { recursive: true });

const source = `${out}/nib-source.png`;
const meta = await sharp(source).metadata();
const height = Math.min(meta.height, 640);

const base = await sharp(source)
  .extract({ left: 0, top: 0, width: meta.width, height })
  .resize({ width: 1000, withoutEnlargement: false })
  .png()
  .toBuffer();

const redact = { left: 430, top: 430, width: 555, height: 98 };
const redacted = await sharp(base).extract(redact).blur(10).toBuffer();

await sharp(base)
  .composite([{ input: redacted, left: redact.left, top: redact.top }])
  .jpeg({ quality: 88, mozjpeg: true })
  .toFile(`${out}/nib.jpg`);

console.log(`${out}/nib.jpg <- ${source} (alamat & kontak diburamkan)`);
