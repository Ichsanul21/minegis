import { describe, expect, it } from 'vitest';
import shp from 'shpjs';
import { buildShpZip } from './shpWriter';
import type { Parcel } from './types';

const base: Omit<Parcel, 'id' | 'code' | 'geometry'> = {
  siteId: 'site-test',
  certNo: 'SHM 1',
  rightType: 'SHM',
  ownerId: 'o1',
  ownerName: 'Pemilik Uji',
  village: 'Desa Uji',
  district: 'Kecamatan Uji',
  areaDoc: 10_000,
  areaSurvey: 10_000,
  areaGeom: 10_000,
  status: 'IDENTIFIKASI',
  progress: 5,
  value: 1_000_000,
  geomSource: 'test',
  accuracy: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const parcels: Parcel[] = [
  {
    ...base,
    id: 'p1',
    code: '64.01.1.0001',
    geometry: {
      type: 'Polygon',
      coordinates: [[[116.3, -1.3], [116.31, -1.3], [116.31, -1.29], [116.3, -1.29], [116.3, -1.3]]],
    },
  },
  {
    ...base,
    id: 'p2',
    code: '64.01.1.0002',
    geometry: {
      type: 'MultiPolygon',
      coordinates: [
        [[[116.32, -1.3], [116.33, -1.3], [116.33, -1.29], [116.32, -1.29], [116.32, -1.3]]],
        [[[116.34, -1.3], [116.35, -1.3], [116.35, -1.29], [116.34, -1.29], [116.34, -1.3]]],
      ],
    },
  },
];

describe('buildShpZip', () => {
  it('keeps one shapefile record per parcel, including MultiPolygon', async () => {
    const bytes = await buildShpZip(parcels);
    const result = await shp(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    const layers = Array.isArray(result) ? result : [result];
    const features = layers.flatMap((layer: any) => layer.features ?? []);
    expect(features).toHaveLength(2);
    expect(features.map((f: any) => f.properties.code).sort()).toEqual(['64.01.1.0001', '64.01.1.0002']);
    expect(features.some((f: any) => f.geometry.type === 'MultiPolygon')).toBe(true);
  });
});
