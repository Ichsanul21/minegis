import JSZip from 'jszip';
import writeShapefile from 'shp-write/src/write.js';
import { rewind } from '@turf/turf';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import type { Parcel } from './types';

/**
 * shp-write's public zip() helper bundles every polygon into one shapefile
 * record and drops MultiPolygon features. This writer calls the low-level
 * record writer directly so each parcel stays its own feature.
 */
export async function buildShpZip(parcels: Parcel[]): Promise<Uint8Array> {
  const ascii = (value: string | null | undefined) => {
    const text = (value ?? '').normalize('NFKD').replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
    return text || '-';
  };
  const rows = parcels.map((p) => ({
    code: ascii(p.code),
    owner: ascii(p.ownerName),
    village: ascii(p.village),
    district: ascii(p.district),
    status: ascii(p.status),
    area_m2: Math.round(p.areaGeom),
    area_ha: +(p.areaGeom / 10_000).toFixed(2),
    geom_src: ascii(p.geomSource),
    cert_no: ascii(p.certNo),
    right_type: ascii(p.rightType),
  }));

  const geometries = parcels.map((p) => {
    let geometry = p.geometry;
    try {
      const rewound = rewind(
        { type: 'Feature', properties: {}, geometry } as Feature<Polygon | MultiPolygon>,
        { reverse: true },
      );
      geometry = (rewound as Feature<Polygon | MultiPolygon>).geometry as typeof geometry;
    } catch { /* keep original orientation */ }
    return geometry.type === 'Polygon'
      ? geometry.coordinates
      : geometry.coordinates.flat(1);
  });

  const globalScope = globalThis as unknown as { offset?: number };
  const hadOffset = 'offset' in globalScope;
  const previousOffset = globalScope.offset;
  // The bundled dbf writer assigns to an implicit global `offset`; module
  // strict mode otherwise throws before it can emit the .dbf file.
  globalScope.offset = 0;

  try {
    const bytes = await new Promise<Uint8Array>((resolve, reject) => {
      writeShapefile(rows, 'POLYGON', geometries, async (err, files) => {
        if (err) { reject(err); return; }
        try {
          const zip = new JSZip();
          const folder = zip.folder('persil');
          if (!folder) throw new Error('Gagal membuat arsip SHP.');
          folder.file('persil.shp', files.shp.buffer, { binary: true });
          folder.file('persil.shx', files.shx.buffer, { binary: true });
          folder.file('persil.dbf', files.dbf.buffer, { binary: true });
          folder.file('persil.prj', files.prj);
          resolve(await zip.generateAsync({ type: 'uint8array', compression: 'STORE' }));
        } catch (e) {
          reject(e);
        }
      });
    });

    return bytes;
  } finally {
    if (hadOffset) globalScope.offset = previousOffset;
    else delete globalScope.offset;
  }
}
