import { readFileSync, writeFileSync } from 'node:fs';
import shp from 'shpjs';
import { bbox, booleanIntersects, featureCollection, intersect, simplify, truncate, union } from '@turf/turf';

const zipPath = 'shp/PENAJAMPASERUTARA/PENAJAMPASERUTARA/PENAJAMPASERUTARAEEST.zip';
const dir = 'public/data/penajam';
const penajam = JSON.parse(readFileSync(`${dir}/kecamatan.geojson`, 'utf8'));
const unionFc = union(featureCollection(penajam.features));
console.log('penajam bbox', bbox(unionFc).map((n) => +n.toFixed(4)));

const buf = readFileSync(zipPath);
const result = await shp(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const layers = Array.isArray(result) ? result : [result];

const names = {
  AGRISAWAH_AR_50K: 'sawah',
  AGRILADANG_AR_50K: 'ladang',
  AGRIKEBUN_AR_50K: 'kebun',
  AGRITANAMCAMPUR_AR_50K: 'tanam_campur',
};

for (const fc of layers) {
  const key = Object.keys(names).find((k) => String(fc.fileName ?? '').includes(k));
  if (!key) continue;
  const hits = fc.features.filter((f) => {
    try { return booleanIntersects(f, unionFc); } catch { return false; }
  });
  console.log(key, 'total', fc.features.length, 'in penajam', hits.length);
  const clipped = [];
  for (const f of hits) {
    try {
      const c = intersect(featureCollection([f, unionFc]));
      if (c) clipped.push({ ...c, properties: f.properties });
    } catch { /* ignore */ }
  }
  const simplified = simplify(featureCollection(clipped), { tolerance: 0.00002, highQuality: true });
  const truncated = truncate(simplified, { precision: 6 });
  const out = `${dir}/${names[key]}.geojson`;
  writeFileSync(out, JSON.stringify(truncated));
  console.log(' wrote', out, 'features', truncated.features.length, (JSON.stringify(truncated).length / 1024 / 1024).toFixed(2), 'MB');
}
