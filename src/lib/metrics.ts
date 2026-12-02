import type {
  DatasetVersion,
  DocumentRec,
  Issue,
  Parcel,
  ParcelStatus,
  Site,
  Target,
} from './types';
import { DOC_RULES, STATUSES, STATUS_MAP } from './constants';
import { daysBetween } from './format';
import { detectInvalidGeometries, detectOverlaps, type OverlapPair } from './quality';

export interface SiteMetric {
  site: Site;
  totalArea: number;
  realizedArea: number;
  targetArea: number;
  pct: number;
  count: number;
  doneCount: number;
}

export interface VillageMetric {
  village: string;
  count: number;
  totalArea: number;
  realizedArea: number;
  avgProgress: number;
}

export interface Metrics {
  totalArea: number;
  realizedArea: number;
  targetArea: number;
  pct: number;
  variance: number;
  doneCount: number;
  totalCount: number;
  progressAvg: number;
  docCompleteness: number;
  stalled: Parcel[];
  areaMismatch: Parcel[];
  disputes: Parcel[];
  docMissing: { parcel: Parcel; missing: string[] }[];
  overlaps: OverlapPair[];
  invalidGeometry: Parcel[];
  outsideSite: Parcel[];
  slivers: Parcel[];
  duplicateGeometry: OverlapPair[];
  dataQualityScore: number;
  bySite: SiteMetric[];
  byVillage: VillageMetric[];
  byStatus: { status: ParcelStatus; count: number; area: number }[];
  sCurve: { month: string; plan: number; actual: number }[];
  freshness: { version?: DatasetVersion; staleDays: number; publishedAt?: string };
  village?: string;
  targetProrated: boolean;
}

export const ACTIVE_STATUSES: ParcelStatus[] = STATUSES
  .map((s) => s.key)
  .filter((s) => s !== 'DIBATALKAN');

export function isActive(p: Parcel): boolean {
  return !p.archived && p.status !== 'DIBATALKAN';
}

export function isRealized(p: Parcel): boolean {
  return p.status === 'PELEPASAN' || p.status === 'SELESAI';
}

export function scopeParcels(parcels: Parcel[], siteId: string): Parcel[] {
  return siteId === 'all' ? parcels : parcels.filter((p) => p.siteId === siteId);
}

function sumArea(list: Parcel[]): number {
  return list.reduce((s, p) => s + p.areaSurvey, 0);
}

function targetFor(args: {
  allParcels: Parcel[];
  sites: Site[];
  targets: Target[];
  siteId: string;
  village?: string;
}): { area: number; count: number; prorated: boolean } {
  const { allParcels, sites, targets, siteId, village } = args;
  const scopedSites = siteId === 'all' ? sites : sites.filter((s) => s.id === siteId);
  if (!village) {
    return {
      area: targets.filter((t) => siteId === 'all' || t.siteId === siteId).reduce((s, t) => s + t.targetArea, 0),
      count: targets.filter((t) => siteId === 'all' || t.siteId === siteId).reduce((s, t) => s + t.targetCount, 0),
      prorated: false,
    };
  }
  let area = 0;
  let count = 0;
  for (const site of scopedSites) {
    const siteParcels = allParcels.filter((p) => p.siteId === site.id && isActive(p));
    const villageParcels = siteParcels.filter((p) => p.village === village);
    if (!villageParcels.length) continue;
    const t = targets.filter((x) => x.siteId === site.id).reduce(
      (acc, x) => ({ area: acc.area + x.targetArea, count: acc.count + x.targetCount }),
      { area: 0, count: 0 },
    );
    const siteArea = sumArea(siteParcels);
    if (siteArea > 0) area += t.area * (sumArea(villageParcels) / siteArea);
    if (siteParcels.length > 0) count += t.count * (villageParcels.length / siteParcels.length);
  }
  return { area, count, prorated: true };
}

function easeInOut(x: number): number {
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

export function computeMetrics(args: {
  parcels: Parcel[];
  sites: Site[];
  targets: Target[];
  documents: DocumentRec[];
  issues: Issue[];
  versions: DatasetVersion[];
  siteId: string;
  village?: string;
  stalledDays?: number;
}): Metrics {
  const { sites, targets, documents, issues, versions, siteId, village, stalledDays = 35 } = args;
  const base = scopeParcels(args.parcels, siteId).filter((p) => !p.archived);
  const parcels = village ? base.filter((p) => p.village === village) : base;
  const active = parcels.filter((p) => p.status !== 'DIBATALKAN');
  const totalArea = sumArea(active);
  const realizedArea = sumArea(active.filter(isRealized));
  const tgt = targetFor({ allParcels: args.parcels, sites, targets, siteId, village });
  const targetArea = Math.round(tgt.area);
  const doneCount = active.filter(isRealized).length;
  const totalCount = active.length;
  const progressAvg = active.length ? active.reduce((s, p) => s + p.progress, 0) / active.length : 0;

  const docsByParcel = new Map<string, DocumentRec[]>();
  for (const d of documents) {
    const list = docsByParcel.get(d.parcelId) ?? [];
    list.push(d);
    docsByParcel.set(d.parcelId, list);
  }

  const docMissing: { parcel: Parcel; missing: string[] }[] = [];
  let requiredSlots = 0;
  let filledSlots = 0;
  for (const p of active) {
    const required = DOC_RULES[p.status];
    if (!required.length) continue;
    const docs = docsByParcel.get(p.id) ?? [];
    const filled = new Set(docs.map((d) => d.type));
    const missing = required.filter((t) => !filled.has(t));
    requiredSlots += required.length;
    filledSlots += required.length - missing.length;
    if (missing.length) docMissing.push({ parcel: p, missing });
  }

  const stalled = active.filter(
    (p) => !isRealized(p) && p.status !== 'BERMASALAH' && daysBetween(p.updatedAt) > stalledDays,
  );
  const areaMismatch = active.filter(
    (p) => p.areaDoc > 0 && Math.abs(p.areaGeom - p.areaDoc) / p.areaDoc > 0.05,
  );
  const disputes = active.filter((p) => p.status === 'BERMASALAH');
  const overlaps = detectOverlaps(active);
  const invalidGeometry = detectInvalidGeometries(active);
  const duplicateGeometry = overlaps.filter((o) => o.pct > 95);
  const outsideSite = active.filter((p) => {
    const site = sites.find((s) => s.id === p.siteId);
    if (!site?.geometry) return false;
    // cheap bbox test; exact check already available in quality for edits
    const b = site.geometry.type === 'Polygon' ? site.geometry.coordinates.flat() : site.geometry.coordinates.flat(2);
    const xs = b.map((c) => c[0]);
    const ys = b.map((c) => c[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const pb = p.geometry.type === 'Polygon' ? p.geometry.coordinates.flat() : p.geometry.coordinates.flat(2);
    return pb.some(([x, y]) => x < minX || x > maxX || y < minY || y > maxY);
  });
  const slivers = active.filter((p) => p.areaGeom > 0 && p.areaGeom < 100);

  const issueIds = new Set<string>();
  for (const o of overlaps) {
    issueIds.add(o.a.id);
    issueIds.add(o.b.id);
  }
  for (const p of [...invalidGeometry, ...outsideSite, ...slivers]) issueIds.add(p.id);
  const dataQualityScore = active.length ? Math.max(0, 100 - (issueIds.size / active.length) * 100) : 100;

  const scopeSites = siteId === 'all' ? sites : sites.filter((s) => s.id === siteId);
  const bySite: SiteMetric[] = scopeSites.map((site) => {
    const list = parcels.filter((p) => p.siteId === site.id && p.status !== 'DIBATALKAN');
    const total = sumArea(list);
    const real = sumArea(list.filter(isRealized));
    const siteTarget = targetFor({ allParcels: args.parcels, sites, targets, siteId: site.id, village });
    return {
      site,
      totalArea: total,
      realizedArea: real,
      targetArea: Math.round(siteTarget.area),
      pct: siteTarget.area ? (real / siteTarget.area) * 100 : 0,
      count: list.length,
      doneCount: list.filter(isRealized).length,
    };
  });

  const byStatus = STATUSES.map((s) => {
    const list = active.filter((p) => p.status === s.key);
    return { status: s.key, count: list.length, area: sumArea(list) };
  });

  const villageMap = new Map<string, Parcel[]>();
  for (const p of active) {
    const list = villageMap.get(p.village) ?? [];
    list.push(p);
    villageMap.set(p.village, list);
  }
  const byVillage = Array.from(villageMap.entries()).map(([name, list]) => ({
    village: name,
    count: list.length,
    totalArea: sumArea(list),
    realizedArea: sumArea(list.filter(isRealized)),
    avgProgress: list.length ? list.reduce((s, p) => s + p.progress, 0) / list.length : 0,
  })).sort((a, b) => a.village.localeCompare(b.village));

  const year = 2026;
  const sCurve = Array.from({ length: 12 }, (_, m) => {
    const plan = targetArea * easeInOut((m + 1) / 12);
    const end = new Date(year, m + 1, 1).getTime();
    const actual = active
      .filter(isRealized)
      .filter((p) => new Date(p.updatedAt).getTime() < end)
      .reduce((s, p) => s + p.areaSurvey, 0);
    return {
      month: new Date(year, m, 1).toLocaleDateString('id-ID', { month: 'short' }),
      plan: Math.round(plan),
      actual: Math.round(actual),
    };
  });

  const scopedVersions = versions
    .filter((v) => v.status === 'published' && (siteId === 'all' || v.siteId === siteId))
    .filter((v) => v.publishedAt)
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
  const latest = scopedVersions[0];
  const staleDays = latest?.publishedAt ? daysBetween(latest.publishedAt) : 999;

  return {
    totalArea,
    realizedArea,
    targetArea,
    pct: targetArea ? (realizedArea / targetArea) * 100 : 0,
    variance: realizedArea - targetArea,
    doneCount,
    totalCount,
    progressAvg,
    docCompleteness: requiredSlots ? (filledSlots / requiredSlots) * 100 : 100,
    stalled,
    areaMismatch,
    disputes,
    docMissing,
    overlaps,
    invalidGeometry,
    outsideSite,
    slivers,
    duplicateGeometry,
    dataQualityScore,
    bySite,
    byVillage,
    byStatus,
    sCurve,
    freshness: { version: latest, staleDays, publishedAt: latest?.publishedAt },
    village,
    targetProrated: tgt.prorated,
  };
}

export function statusCount(parcels: Parcel[], status: ParcelStatus): number {
  return parcels.filter((p) => p.status === status).length;
}

export function statusColor(status: ParcelStatus): string {
  return STATUS_MAP[status].color;
}
