import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const out = 'proposal/assets/portfolio';
mkdirSync(out, { recursive: true });

const jobs = [
  {
    input: `${out}/samarisk.png`,
    output: `${out}/samarisk.jpg`,
  },
  {
    input: `${out}/bungateratai.png`,
    output: `${out}/bungateratai.jpg`,
  },
  {
    input: 'proposal/assets/terraimpact/WhatsApp Image 2026-11-28 at 09.43.08.jpeg',
    output: `${out}/terraimpact-map.jpg`,
    crop: { left: 384, top: 250, width: 1070, height: 580 },
  },
  {
    input: 'proposal/assets/terraimpact/WhatsApp Image 2026-11-28 at 09.43.07.jpeg',
    output: `${out}/terraimpact-summary.jpg`,
    crop: { left: 384, top: 350, width: 1070, height: 350 },
  },
];

for (const job of jobs) {
  let image = sharp(job.input);
  if (job.crop) image = image.extract(job.crop);
  await image
    .resize({ width: 1200, withoutEnlargement: true })
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(job.output);
  console.log(`${job.output} <- ${job.input}`);
}
