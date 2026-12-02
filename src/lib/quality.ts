import { feature, featureCollection, intersect, kinks, union } from '@turf/turf';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { geometryArea, geometryBBox, normalizeGeometry } from './geo';
import type { Geometry, Parcel, Site } from './types';

export interface OverlapPair {
  a: Parcel;
  b: Parcel;
  area: number;
  pct: number;
  geometry: Geometry;
}

function bboxOverlap(a: [number, number, number, number], b: [number, number, number, number]): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

/** Pairwise polygon overlap detection with bbox prefilter. */
export function detectOverlaps(parcels: Parcel[], minAreaM2 = 1): OverlapPair[] {
  const items = parcels
    .filter((p) => !p.archived)
    .map((p) => ({ p, bbox: geometryBBox(p.geometry) }));
  const out: OverlapPair[] = [];

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (!bboxOverlap(items[i].bbox, items[j].bbox)) continue;
      try {
        const f1 = feature(items[i].p.geometry) as Feature<Polygon | MultiPolygon>;
        const f2 = feature(items[j].p.geometry) as Feature<Polygon | MultiPolygon>;
        const inter = intersect(featureCollection([f1, f2]));
        if (!inter) continue;
        const geom = normalizeGeometry(inter.geometry);
        if (!geom) continue;
        const ov = geometryArea(geom);
        if (ov <= minAreaM2) continue;
        const smaller = Math.min(items[i].p.areaGeom || ov, items[j].p.areaGeom || ov);
        out.push({
          a: items[i].p,
          b: items[j].p,
          area: ov,
          pct: smaller ? (ov / smaller) * 100 : 0,
          geometry: geom,
        });
      } catch {
        /* geometry pair not measurable */
      }
    }
  }
  return out;
}

/** Self-intersecting / invalid polygons detected via turf kinks. */
export function detectInvalidGeometries(parcels: Parcel[]): Parcel[] {
  const out: Parcel[] = [];
  for (const p of parcels) {
    if (p.archived) continue;
    try {
      const k = kinks(feature(p.geometry) as Feature<Polygon | MultiPolygon>);
      if (k.features.length > 0) out.push(p);
    } catch {
      out.push(p);
    }
  }
  return out;
}

export interface QualityIssue {
  severity: 'warn' | 'error';
  code: string;
  message: string;
}

const MIN_AREA_M2 = 100;

export function validateParcelGeometry(
  parcel: Parcel,
  allParcels: Parcel[],
  site?: Site,
  thresholds: { warnPct: number; blockPct: number } = { warnPct: 0.5, blockPct: 5 },
): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const area = geometryArea(parcel.geometry);
  if (area < MIN_AREA_M2) {
    issues.push({ severity: 'error', code: 'AREA_TOO_SMALL', message: `Luas ${area.toFixed(0)} m² di bawah minimum ${MIN_AREA_M2} m².` });
  }
  try {
    const k = kinks(feature(parcel.geometry) as Feature<Polygon | MultiPolygon>);
    if (k.features.length) {
      issues.push({ severity: 'error', code: 'SELF_INTERSECTION', message: 'Geometri memotong dirinya sendiri.' });
    }
  } catch {
    issues.push({ severity: 'error', code: 'GEOMETRY_INVALID', message: 'Geometri tidak dapat dibaca.' });
  }

  if (site?.geometry) {
    try {
      const inter = intersect(featureCollection([
        feature(parcel.geometry) as Feature<Polygon | MultiPolygon>,
        feature(site.geometry) as Feature<Polygon | MultiPolygon>,
      ]));
      const inside = inter ? geometryArea(normalizeGeometry(inter.geometry) ?? parcel.geometry) : 0;
      if (inside / Math.max(1, area) < 0.98) {
        issues.push({ severity: 'error', code: 'OUTSIDE_SITE', message: 'Sebagian bidang berada di luar batas site.' });
      }
    } catch { /* ignore */ }
  }

  const others = allParcels.filter((p) => p.id !== parcel.id && !p.archived);
  for (const o of others) {
    if (!bboxOverlap(geometryBBox(parcel.geometry), geometryBBox(o.geometry))) continue;
    try {
      const inter = intersect(featureCollection([
        feature(parcel.geometry) as Feature<Polygon | MultiPolygon>,
        feature(o.geometry) as Feature<Polygon | MultiPolygon>,
      ]));
      if (!inter) continue;
      const g = normalizeGeometry(inter.geometry);
      if (!g) continue;
      const ov = geometryArea(g);
      if (ov < 1) continue;
      const pct = (ov / Math.max(1, area)) * 100;
      if (pct >= 95) {
        issues.push({ severity: 'error', code: 'DUPLICATE_GEOMETRY', message: `Geometri hampir identik dengan ${o.code} (${pct.toFixed(1)}%).` });
      } else if (pct >= thresholds.blockPct) {
        issues.push({ severity: 'error', code: 'OVERLAP_BLOCK', message: `Tumpang tindih ${pct.toFixed(1)}% dengan ${o.code}.` });
      } else if (pct >= thresholds.warnPct) {
        issues.push({ severity: 'warn', code: 'OVERLAP_WARN', message: `Tumpang tindih ${pct.toFixed(1)}% dengan ${o.code}.` });
      }
    } catch { /* ignore */ }
  }
  return issues;
}

export function validateSplit(parent: Parcel, children: Geometry[]): QualityIssue[] {
  const issues: QualityIssue[] = [];
  if (children.length < 2) issues.push({ severity: 'error', code: 'SPLIT_COUNT', message: 'Split memerlukan minimal 2 bidang anak.' });
  const parentArea = geometryArea(parent.geometry);
  let sum = 0;
  for (const child of children) {
    const a = geometryArea(child);
    sum += a;
    if (a < MIN_AREA_M2) issues.push({ severity: 'error', code: 'SPLIT_MIN_AREA', message: `Ada anak dengan luas < ${MIN_AREA_M2} m².` });
    try {
      const inter = intersect(featureCollection([
        feature(parent.geometry) as Feature<Polygon | MultiPolygon>,
        feature(child) as Feature<Polygon | MultiPolygon>,
      ]));
      const inside = inter ? geometryArea(normalizeGeometry(inter.geometry) ?? child) : 0;
      if (inside / Math.max(1, a) < 0.98) issues.push({ severity: 'error', code: 'SPLIT_OUTSIDE', message: 'Ada anak yang keluar dari bidang induk.' });
    } catch { /* ignore */ }
  }
  for (let i = 0; i < children.length; i++) {
    for (let j = i + 1; j < children.length; j++) {
      try {
        const inter = intersect(featureCollection([
          feature(children[i]) as Feature<Polygon | MultiPolygon>,
          feature(children[j]) as Feature<Polygon | MultiPolygon>,
        ]));
        if (inter && geometryArea(normalizeGeometry(inter.geometry) ?? children[i]) > 1) {
          issues.push({ severity: 'error', code: 'SPLIT_OVERLAP', message: 'Bidang anak saling tumpang tindih.' });
        }
      } catch { /* ignore */ }
    }
  }
  if (Math.abs(sum - parentArea) / Math.max(1, parentArea) > 0.01) {
    issues.push({ severity: 'error', code: 'SPLIT_AREA', message: 'Total luas anak berbeda >1% dari induk.' });
  }
  return issues;
}

export function validateMerge(parts: Parcel[]): { issues: QualityIssue[]; geometry?: Geometry } {
  const issues: QualityIssue[] = [];
  if (parts.length < 2) issues.push({ severity: 'error', code: 'MERGE_COUNT', message: 'Merge memerlukan minimal 2 bidang.' });
  if (new Set(parts.map((p) => p.siteId)).size > 1) {
    issues.push({ severity: 'error', code: 'MERGE_SITE', message: 'Bidang berasal dari site berbeda.' });
  }
  let geometry: Geometry | undefined;
  try {
    const merged = union(featureCollection(parts.map((p) => feature(p.geometry) as Feature<Polygon | MultiPolygon>)));
    if (!merged) {
      issues.push({ severity: 'error', code: 'MERGE_FAILED', message: 'Gagal menggabungkan geometri.' });
      return { issues, geometry };
    }
    geometry = normalizeGeometry(merged.geometry) ?? undefined;
    if (geometry?.type !== 'Polygon') {
      issues.push({ severity: 'error', code: 'MERGE_DISJOINT', message: 'Bidang tidak berdekatan; hasil merge bukan satu polygon.' });
    }
  } catch {
    issues.push({ severity: 'error', code: 'MERGE_FAILED', message: 'Gagal menggabungkan geometri.' });
  }
  return { issues, geometry };
}
