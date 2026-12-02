import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const SRC = process.env.BRAND_SRC ?? 'D:/ICHSAN/Proposal ALK';
const OUT = 'public/brand';

await mkdir(OUT, { recursive: true });

const trim = (file) => sharp(`${SRC}/${file}`).ensureAlpha().trim({ threshold: 1 });

const icon = await trim('LOGO ALENKOSA ICON.png').png().toBuffer();
const wordmark = await trim('LOGO ALENKOSA TEXT.png').png().toBuffer();
const lockup = await trim('LOGO ALENKOSA ICON TEXT.png').png().toBuffer();

async function save(buffer, name, width) {
  let img = sharp(buffer);
  if (width) img = img.resize({ width, withoutEnlargement: true });
  await img.png({ compressionLevel: 9 }).toFile(`${OUT}/${name}`);
}

await save(icon, 'alenkosa-icon.png', 512);
await save(wordmark, 'alenkosa-wordmark.png', 1800);
await save(lockup, 'alenkosa-lockup.png', 2000);

// White variants for dark sidebar, map watermark, and dark slide surfaces.
await save(await sharp(icon).negate({ alpha: false }).png().toBuffer(), 'alenkosa-icon-white.png', 512);
await save(await sharp(wordmark).negate({ alpha: false }).png().toBuffer(), 'alenkosa-wordmark-white.png', 1800);
await save(await sharp(lockup).negate({ alpha: false }).png().toBuffer(), 'alenkosa-lockup-white.png', 2000);

const whiteIcon = sharp(await sharp(icon).negate({ alpha: false }).png().toBuffer());

async function appIcon(size, file, padding = 0.18) {
  const inner = Math.round(size * (1 - padding * 2));
  const glyph = await whiteIcon.clone().resize(inner, inner, { fit: 'contain' }).png().toBuffer();
  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: '#0d1b13',
    },
  })
    .composite([{ input: glyph, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toFile(`${OUT}/${file}`);
}

await appIcon(192, 'icon-192.png');
await appIcon(512, 'icon-512.png');
await appIcon(512, 'icon-maskable-512.png', 0.26);
await appIcon(180, 'apple-touch-icon.png', 0.16);
await appIcon(64, 'favicon-64.png', 0.12);
await appIcon(32, 'favicon-32.png', 0.08);

const meta = await Promise.all(
  ['alenkosa-icon.png', 'alenkosa-icon-white.png', 'alenkosa-wordmark.png', 'alenkosa-lockup.png', 'icon-192.png', 'icon-512.png']
    .map(async (name) => {
      const m = await sharp(`${OUT}/${name}`).metadata();
      return `${name}: ${m.width}x${m.height}`;
    }),
);
console.log(meta.join('\n'));
