import { describe, expect, it } from 'vitest';
import { computeMetrics } from './metrics';
import type { Geometry, Parcel, Site, Target } from './types';

function square(x: number, y: number, size = 0.001): Geometry {
  return { type: 'Polygon', coordinates: [[[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]]] };
}

function parcel(id: string, village: string, area: number, status: Parcel['status'], x: number): Parcel {
  return {
    id,
    siteId: 'site-a',
    code: id,
    certNo: '',
    rightType: 'SHM',
    ownerId: 'o1',
    ownerName: 'Pemilik',
    village,
    district: 'Kec',
    areaDoc: area,
    areaSurvey: area,
    areaGeom: area,
    status,
    progress: status === 'SELESAI' ? 100 : 5,
    value: area * 1000,
    geometry: square(x, 0),
    geomSource: 'test',
    accuracy: 0.1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
  };
}

const site: Site = {
  id: 'site-a', code: 'A', name: 'Site A', color: '#000', center: [0, 0],
  targetArea: 1000, targetCount: 10, geometry: square(0, 0, 0.1),
};

const target: Target = { id: 't1', siteId: 'site-a', period: '2026', targetArea: 1000, targetCount: 10 };

describe('computeMetrics', () => {
  const parcels = [
    parcel('p1', 'Desa A', 500, 'SELESAI', 0),
    parcel('p2', 'Desa B', 500, 'IDENTIFIKASI', 0.01),
  ];

  it('menghitung capaian dasar', () => {
    const m = computeMetrics({
      parcels, sites: [site], targets: [target], documents: [], issues: [], versions: [], siteId: 'site-a',
    });
    expect(m.totalArea).toBe(1000);
    expect(m.realizedArea).toBe(500);
    expect(m.pct).toBe(50);
    expect(m.targetArea).toBe(1000);
    expect(m.byVillage).toHaveLength(2);
  });

  it('membagi target secara prorata per desa', () => {
    const m = computeMetrics({
      parcels, sites: [site], targets: [target], documents: [], issues: [], versions: [], siteId: 'site-a', village: 'Desa A',
    });
    expect(m.targetArea).toBe(500);
    expect(m.targetProrated).toBe(true);
    expect(m.totalArea).toBe(500);
    expect(m.realizedArea).toBe(500);
    expect(m.pct).toBe(100);
  });

  it('mengecualikan persil dibatalkan', () => {
    const m = computeMetrics({
      parcels: [...parcels, { ...parcel('p3', 'Desa A', 100, 'DIBATALKAN', 0.02) }],
      sites: [site], targets: [target], documents: [], issues: [], versions: [], siteId: 'site-a',
    });
    expect(m.totalCount).toBe(2);
    expect(m.totalArea).toBe(1000);
  });
});
