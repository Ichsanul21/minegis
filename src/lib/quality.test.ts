import { describe, expect, it } from 'vitest';
import { detectInvalidGeometries, detectOverlaps, validateMerge, validateParcelGeometry, validateSplit } from './quality';
import type { Geometry, Parcel, Site } from './types';

function square(x: number, y: number, size = 0.01): Geometry {
  return {
    type: 'Polygon',
    coordinates: [[[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]]],
  };
}

function rect(x: number, y: number, w: number, h: number): Geometry {
  return {
    type: 'Polygon',
    coordinates: [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]],
  };
}

function parcel(id: string, code: string, geometry: Geometry, extra: Partial<Parcel> = {}): Parcel {
  return {
    id,
    siteId: 'site-a',
    code,
    certNo: '',
    rightType: 'SHM',
    ownerId: 'o1',
    ownerName: 'Pemilik',
    village: 'Desa',
    district: 'Kec',
    areaDoc: 1000,
    areaSurvey: 1000,
    areaGeom: 1000,
    status: 'IDENTIFIKASI',
    progress: 5,
    value: 0,
    geometry,
    geomSource: 'test',
    accuracy: 0.1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  };
}

describe('detectOverlaps', () => {
  it('menemukan irisan dua bidang', () => {
    const a = parcel('a', 'A', square(0, 0, 0.02));
    const b = parcel('b', 'B', square(0.01, 0.01, 0.02));
    const overlaps = detectOverlaps([a, b]);
    expect(overlaps).toHaveLength(1);
    expect(overlaps[0].area).toBeGreaterThan(0);
  });

  it('tidak menghitung bidang yang hanya bersentuhan tepi', () => {
    const a = parcel('a', 'A', square(0, 0, 0.01));
    const b = parcel('b', 'B', square(0.01, 0, 0.01));
    expect(detectOverlaps([a, b])).toHaveLength(0);
  });
});

describe('detectInvalidGeometries', () => {
  it('mendeteksi self-intersection', () => {
    const bowtie: Geometry = {
      type: 'Polygon',
      coordinates: [[[0, 0], [0.02, 0.02], [0.02, 0], [0, 0.02], [0, 0]]],
    };
    const p = parcel('a', 'A', bowtie);
    expect(detectInvalidGeometries([p])).toHaveLength(1);
  });
});

describe('validateParcelGeometry', () => {
  const site: Site = {
    id: 'site-a', code: 'S', name: 'Site', color: '#000', center: [0.05, 0.05],
    targetArea: 1000, targetCount: 1, geometry: square(0, 0, 0.1),
  };

  it('menandai bidang di luar site', () => {
    const p = parcel('a', 'A', square(0.2, 0.2, 0.01), { areaGeom: 100 });
    const issues = validateParcelGeometry(p, [p], site);
    expect(issues.some((i) => i.code === 'OUTSIDE_SITE')).toBe(true);
  });

  it('menandai overlap besar sebagai error', () => {
    const a = parcel('a', 'A', square(0, 0, 0.02));
    const b = parcel('b', 'B', square(0, 0, 0.02));
    const issues = validateParcelGeometry(a, [a, b], site);
    expect(issues.some((i) => i.code === 'DUPLICATE_GEOMETRY' || i.code === 'OVERLAP_BLOCK')).toBe(true);
  });
});

describe('split & merge validation', () => {
  it('menerima split dua bagian', () => {
    const parent = parcel('p', 'P', square(0, 0, 0.02));
    const issues = validateSplit(parent, [rect(0, 0, 0.01, 0.02), rect(0.01, 0, 0.01, 0.02)]);
    expect(issues.filter((i) => i.severity === 'error')).toHaveLength(0);
  });

  it('menolak merge bidang terpisah', () => {
    const a = parcel('a', 'A', square(0, 0, 0.01));
    const b = parcel('b', 'B', square(0.5, 0.5, 0.01));
    const { issues } = validateMerge([a, b]);
    expect(issues.some((i) => i.code === 'MERGE_DISJOINT')).toBe(true);
  });

  it('menerima merge bidang berdekatan', () => {
    const a = parcel('a', 'A', rect(0, 0, 0.01, 0.01));
    const b = parcel('b', 'B', rect(0.01, 0, 0.01, 0.01));
    const { issues, geometry } = validateMerge([a, b]);
    expect(issues.filter((i) => i.severity === 'error')).toHaveLength(0);
    expect(geometry?.type).toBe('Polygon');
  });
});
