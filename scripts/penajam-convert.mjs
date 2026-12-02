import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import shp from 'shpjs';
import { simplify, truncate, bbox } from '@turf/turf';

const src = join(tmpdir(), 'opencode-penajam/PENAJAMPASERUTARA/PENAJAMPASERUTARA');
const out = 'public/data/penajam';
mkdirSync(out, { recursive: true });

const layers = [
  'ADMINISTRASIKECAMATAN_AR_50K',
  'ADMINISTRASI_LN_50K',
  'TAMBANG_AR_50K',
  'PEMUKIMAN_AR_50K',
  'AGRIKEBUN_AR_50K',
  'SUNGAI_AR_50K',
];

for (const name of layers) {
  const zip = new JSZip();
  let found = 0;
  for (const ext of ['shp', 'shx', 'dbf', 'prj', 'cpg']) {
    const p = `${src}/${name}.${ext}`;
    if (existsSync(p)) {
      zip.file(`${name}.${ext}`, readFileSync(p));
      found++;
    }
  }
  if (!found) { console.log('skip', name); continue; }
  const buf = await zip.generateAsync({ type: 'arraybuffer' });
  const geojson = await shp(buf);
  let fc = geojson;
  if (Array.isArray(fc)) fc = fc[0];
  console.log(name, 'features', fc.features.length, 'bbox', bbox(fc).map((n) => +n.toFixed(5)));
  console.log(' props sample', JSON.stringify(fc.features[0]?.properties ?? {}).slice(0, 300));
  const simplified = simplify(fc, { tolerance: 0.00003, highQuality: true });
  const truncated = truncate(simplified, { precision: 6 });
  const file = `${out}/${name.replace(/_50K$/, '').toLowerCase()}.geojson`;
  writeFileSync(file, JSON.stringify(truncated));
  console.log(' wrote', file, (JSON.stringify(truncated).length / 1024 / 1024).toFixed(2), 'MB');
}
