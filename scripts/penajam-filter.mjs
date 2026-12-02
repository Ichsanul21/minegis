import { readFileSync, writeFileSync } from 'node:fs';
import { bbox, booleanIntersects, featureCollection, intersect, simplify, truncate, union } from '@turf/turf';

const dir = 'public/data/penajam';
const read = (f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));

const admin = read('administrasikecamatan_ar.geojson');
const penajam = admin.features.filter((f) => String(f.properties?.WADMKK ?? '').toUpperCase().replace(/\s+/g, '') === 'PENAJAMPASERUTARA');
console.log('penajam features', penajam.length, penajam.map((f) => f.properties?.NAMOBJ));
const unionFc = union(featureCollection(penajam));
console.log('union', unionFc?.geometry?.type, bbox(unionFc).map((n) => +n.toFixed(4)));

writeFileSync(`${dir}/kecamatan.geojson`, JSON.stringify(truncate(simplify(featureCollection(penajam), { tolerance: 0.00002, highQuality: true }), { precision: 6 })));

for (const [file, out, clip] of [
  ['tambang_ar.geojson', 'tambang.geojson', true],
  ['pemukiman_ar.geojson', 'pemukiman.geojson', false],
  ['agrikebun_ar.geojson', 'agrikebun.geojson', false],
  ['administrasi_ln.geojson', 'batas_admin_ln.geojson', false],
  ['sungai_ar.geojson', 'sungai.geojson', false],
]) {
  const fc = read(file);
  const hits = fc.features.filter((f) => {
    try { return booleanIntersects(f, unionFc); } catch { return false; }
  });
  console.log(file, 'features', fc.features.length, 'in penajam', hits.length);
  let result = hits;
  if (clip) {
    const clipped = [];
    for (const f of hits) {
      try {
        const c = intersect(featureCollection([f, unionFc]));
        if (c) clipped.push({ ...c, properties: f.properties });
      } catch { /* ignore */ }
    }
    result = clipped;
  }
  const simplified = simplify(featureCollection(result), { tolerance: 0.00002, highQuality: true });
  const truncated = truncate(simplified, { precision: 6 });
  writeFileSync(`${dir}/${out}`, JSON.stringify(truncated));
  console.log(' wrote', out, 'features', truncated.features.length, (JSON.stringify(truncated).length / 1024 / 1024).toFixed(2), 'MB');
}
