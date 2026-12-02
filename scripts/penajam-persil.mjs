/**
 * Build real "persil kebun" from the EEST/RBI land-cover layer.
 *
 * Source polygons are real kebun/perkebunan polygons from AGRIKEBUN/AGRILADANG
 * (RBI 50K, supplied in shp/PENAJAMPASERUTARA). Only field/block-sized polygons
 * (<= 500 ha) are promoted to parcel records; the giant plantation blocks stay
 * as a reference layer so acquisition totals stay realistic.
 *
 * Outputs:
 *   public/data/penajam/persil_kebun.geojson       (consumed by the seed)
 *   shp/PENAJAMPASERUTARA/persil_kebun_penajam.zip (deliverable SHP)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import JSZip from 'jszip';
import writeShapefile from 'shp-write/src/write.js';
import { area, booleanPointInPolygon, centroid, point, truncate } from '@turf/turf';

const DIR = 'public/data/penajam';
const OUT_SHP = 'shp/PENAJAMPASERUTARA';
const MAX_HA = 500;

const kebun = JSON.parse(readFileSync(`${DIR}/kebun.geojson`, 'utf8'));
const kecamatan = JSON.parse(readFileSync(`${DIR}/kecamatan.geojson`, 'utf8'));
const kecFeatures = kecamatan.features;

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

const keep = [];
for (const f of kebun.features) {
  const luas = area(f);
  if (!(luas > 0) || luas / 10_000 > MAX_HA) continue;
  const c = centroid(f);
  const kecPos = kecFeatures.findIndex((k) => {
    try { return booleanPointInPolygon(point(c.geometry.coordinates), k); } catch { return false; }
  });
  const kec = kecFeatures[Math.max(0, kecPos)];
  const namaKec = String(kec?.properties?.NAMOBJ ?? '').toUpperCase();
  keep.push({ f, luas, namaKec, kecPos: Math.max(0, kecPos) });
}

keep.sort((a, b) => a.namaKec.localeCompare(b.namaKec) || b.luas - a.luas);

const features = keep.map((item, i) => {
  const seq = String(i + 1).padStart(3, '0');
  return {
    type: 'Feature',
    properties: {
      KODE: `64.01.${item.kecPos + 1}.K${seq}`,
      DESA: '',
      KECAMATAN: item.namaKec,
      LUAS_M2: Math.round(item.luas),
      SUMBER: 'EEST/RBI 50K',
      SITE: `site-${slugify(item.namaKec)}`,
    },
    geometry: item.f.geometry,
  };
});

const fc = truncate({ type: 'FeatureCollection', features }, { precision: 6 });
writeFileSync(`${DIR}/persil_kebun.geojson`, JSON.stringify(fc));
const totalHa = keep.reduce((s, x) => s + x.luas, 0) / 10_000;
console.log(`persil_kebun.geojson: ${features.length} polygons, ${totalHa.toFixed(0)} ha`);

mkdirSync(OUT_SHP, { recursive: true });
const rows = features.map((f) => ({
  KODE: f.properties.KODE,
  KEC: f.properties.KECAMATAN,
  LUAS_M2: f.properties.LUAS_M2,
  SUMBER: f.properties.SUMBER,
}));
// shp-write expects one geometry (array of rings) per feature; MultiPolygon rings
// are flattened into a single multipart polygon.
const geoms = features.map((f) => (
  f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates.flat(1)
));

const zipBuffer = await new Promise((resolve, reject) => {
  writeShapefile(rows, 'POLYGON', geoms, async (err, files) => {
    if (err) { reject(err); return; }
    const zip = new JSZip();
    const folder = zip.folder('persil_kebun');
    folder.file('persil_kebun.shp', files.shp.buffer, { binary: true });
    folder.file('persil_kebun.shx', files.shx.buffer, { binary: true });
    folder.file('persil_kebun.dbf', files.dbf.buffer, { binary: true });
    folder.file('persil_kebun.prj', files.prj);
    resolve(await zip.generateAsync({ type: 'nodebuffer', compression: 'STORE' }));
  });
});

writeFileSync(`${OUT_SHP}/persil_kebun_penajam.zip`, zipBuffer);
console.log(`shp ${OUT_SHP}/persil_kebun_penajam.zip: ${(zipBuffer.length / 1024).toFixed(0)} KB`);
