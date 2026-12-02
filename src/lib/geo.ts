import { area, bbox } from '@turf/turf';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import type { Geometry, Parcel } from './types';

export function uid(prefix = ''): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function geometryArea(g: Geometry): number {
  try {
    const f: Feature<Polygon | MultiPolygon> = { type: 'Feature', properties: {}, geometry: g };
    return area(f);
  } catch {
    return 0;
  }
}

export function geometryBBox(g: Geometry): [number, number, number, number] {
  const f: Feature<Polygon | MultiPolygon> = { type: 'Feature', properties: {}, geometry: g };
  return bbox(f) as [number, number, number, number];
}

export function parcelsBBox(parcels: Parcel[]): [number, number, number, number] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of parcels) {
    const b = geometryBBox(p.geometry);
    minX = Math.min(minX, b[0]);
    minY = Math.min(minY, b[1]);
    maxX = Math.max(maxX, b[2]);
    maxY = Math.max(maxY, b[3]);
  }
  if (!Number.isFinite(minX)) return [116.7, -1.4, 117.0, -1.15];
  return [minX, minY, maxX, maxY];
}

export function geometryCenter(g: Geometry): [number, number] {
  const b = geometryBBox(g);
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
}

export function outerRings(g: Geometry): number[][][] {
  if (g.type === 'Polygon') return g.coordinates;
  return g.coordinates.flat();
}

export function toFeatureCollection(parcels: Parcel[]) {
  return {
    type: 'FeatureCollection' as const,
    features: parcels.map((p) => ({
      type: 'Feature' as const,
      id: p.id,
      properties: {
        parcelId: p.id,
        code: p.code,
        status: p.status,
        owner: p.ownerName,
        village: p.village,
        district: p.district,
        area_survey: p.areaSurvey,
        area_geom: p.areaGeom,
        area_doc: p.areaDoc,
        value: p.value,
        site_id: p.siteId,
      },
      geometry: p.geometry,
    })),
  };
}

/** Convert arbitrary GeoJSON geometry into a supported Polygon/MultiPolygon. */
export function normalizeGeometry(input: unknown): Geometry | null {
  if (!input || typeof input !== 'object') return null;
  const g = input as { type?: string; coordinates?: unknown; geometry?: unknown };
  if (g.type === 'Feature') return normalizeGeometry(g.geometry);
  if (g.type === 'GeometryCollection') {
    const geoms = (input as { geometries?: unknown[] }).geometries ?? [];
    const polys: number[][][][] = [];
    for (const child of geoms) {
      const n = normalizeGeometry(child);
      if (!n) continue;
      if (n.type === 'Polygon') polys.push(n.coordinates);
      else polys.push(...n.coordinates);
    }
    return polys.length ? { type: 'MultiPolygon', coordinates: polys } : null;
  }
  if (g.type === 'Polygon' && Array.isArray(g.coordinates)) {
    return { type: 'Polygon', coordinates: g.coordinates as number[][][] };
  }
  if (g.type === 'MultiPolygon' && Array.isArray(g.coordinates)) {
    return { type: 'MultiPolygon', coordinates: g.coordinates as number[][][][] };
  }
  return null;
}

export function areaDeltaPct(a: number, b: number): number {
  if (!a) return 0;
  return Math.abs(b - a) / a * 100;
}
