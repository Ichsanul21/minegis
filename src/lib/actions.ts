import { bbox, bboxPolygon, feature, featureCollection, intersect } from '@turf/turf';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { db, getSettings, logAudit } from './db';
import { DOC_RULES, progressForStatus } from './constants';
import { geometryArea, normalizeGeometry, uid } from './geo';
import { validateMerge, validateParcelGeometry, validateSplit, type QualityIssue } from './quality';
import type { DocStatus, DocumentRec, Geometry, Parcel, ParcelStatus, Role } from './types';

const MAIN: ParcelStatus[] = [
  'IDENTIFIKASI', 'SOSIALISASI', 'INVENTARISASI', 'PENILAIAN',
  'MUSYAWARAH', 'PEMBAYARAN', 'PELEPASAN', 'SELESAI',
];

function round(n: number, step = 1): number {
  return Math.round(n / step) * step;
}

export class GeometryValidationError extends Error {
  issues: QualityIssue[];
  constructor(issues: QualityIssue[]) {
    super(issues.filter((i) => i.severity === 'error').map((i) => i.message).join(' ') || 'Geometri tidak valid.');
    this.issues = issues;
  }
}

export function nextStatuses(s: ParcelStatus): ParcelStatus[] {
  if (s === 'SELESAI' || s === 'DIBATALKAN') return [];
  if (s === 'BERMASALAH' || s === 'DITUNDA') return ['IDENTIFIKASI', ...MAIN.slice(1, 5), 'DITUNDA', 'DIBATALKAN'];
  const idx = MAIN.indexOf(s);
  const next = idx >= 0 && idx < MAIN.length - 1 ? [MAIN[idx + 1]] : [];
  return [...next, 'BERMASALAH', 'DITUNDA', 'DIBATALKAN'];
}

export async function transitionParcel(args: {
  parcel: Parcel;
  to: ParcelStatus;
  actor: string;
  role: Role;
  note?: string;
  override?: boolean;
}): Promise<void> {
  const { parcel, to, actor, role, note, override } = args;
  const settings = await getSettings();

  if (settings.enforceDocs && MAIN.includes(to)) {
    const docs = await db.documents.where('parcelId').equals(parcel.id).toArray();
    const verified = new Set(docs.filter((d) => d.status === 'verified' || d.status === 'approved').map((d) => d.type));
    const missing = DOC_RULES[to].filter((t) => !verified.has(t));
    if (missing.length) {
      if (!override) {
        throw new Error(`Transisi ke ${to} diblokir. Dokumen belum terverifikasi: ${missing.join(', ')}.`);
      }
      if (role !== 'admin') {
        throw new Error('Hanya Administrator yang dapat melakukan override dokumen.');
      }
    }
  }

  const now = new Date().toISOString();
  await db.transaction('rw', [db.parcels, db.statusHistory, db.issues], async () => {
    await db.parcels.update(parcel.id, {
      status: to,
      progress: progressForStatus(to),
      updatedAt: now,
    });
    await db.statusHistory.add({
      parcelId: parcel.id,
      from: parcel.status,
      to,
      at: now,
      actor,
      note: override ? `${note ?? ''} (override dokumen)`.trim() : note,
    });
    if (to === 'BERMASALAH') {
      await db.issues.put({
        id: uid('issue-'),
        parcelId: parcel.id,
        type: 'DISPUTE',
        severity: 'high',
        status: 'open',
        detail: note || 'Ditandai bermasalah oleh pengguna.',
        createdAt: now,
      });
    }
  });
  await logAudit({
    actor, role, action: override ? 'parcel.transition.override' : 'parcel.transition', entity: 'parcel', entityId: parcel.id,
    detail: `${parcel.status} -> ${to}${note ? ` (${note})` : ''}${override ? ' [override]' : ''}`,
  });
}

export async function updateParcelAttributes(args: {
  parcel: Parcel;
  patch: Partial<Parcel>;
  actor: string;
  role: Role;
}): Promise<void> {
  const { parcel, patch, actor, role } = args;
  const allowed: (keyof Parcel)[] = ['ownerName', 'village', 'district', 'certNo', 'rightType', 'areaDoc', 'value', 'geomSource', 'accuracy'];
  const clean: Partial<Parcel> = { updatedAt: new Date().toISOString() };
  for (const key of allowed) {
    if (patch[key] !== undefined) (clean as Record<string, unknown>)[key] = patch[key];
  }
  await db.parcels.update(parcel.id, clean);
  await logAudit({
    actor, role, action: 'parcel.update', entity: 'parcel', entityId: parcel.id,
    detail: `Perubahan atribut: ${Object.keys(clean).filter((k) => k !== 'updatedAt').join(', ')}`,
  });
}

export async function updateParcelGeometry(args: {
  parcel: Parcel;
  geometry: Geometry;
  actor: string;
  role: Role;
  reason: string;
}): Promise<QualityIssue[]> {
  const { parcel, geometry, actor, role, reason } = args;
  const [all, site, settings] = await Promise.all([
    db.parcels.where('siteId').equals(parcel.siteId).toArray(),
    db.sites.get(parcel.siteId),
    getSettings(),
  ]);
  const draft: Parcel = { ...parcel, geometry };
  const issues = validateParcelGeometry(draft, all, site, {
    warnPct: settings.overlapPctWarn,
    blockPct: settings.overlapPctBlock,
  });
  if (issues.some((i) => i.severity === 'error')) throw new GeometryValidationError(issues);

  const area = round(geometryArea(geometry));
  const now = new Date().toISOString();
  await db.transaction('rw', [db.parcels, db.parcelGeomHistory], async () => {
    await db.parcelGeomHistory.add({
      parcelId: parcel.id,
      at: now,
      actor,
      role,
      reason,
      changeType: 'EDIT',
      geometry: parcel.geometry,
      areaGeom: parcel.areaGeom,
    });
    await db.parcels.update(parcel.id, {
      geometry,
      areaGeom: area,
      areaSurvey: area,
      updatedAt: now,
    });
  });
  await logAudit({
    actor, role, action: 'parcel.geometry.update', entity: 'parcel', entityId: parcel.id,
    detail: `Geometri diperbarui (${area} m²): ${reason}`,
  });
  return issues;
}

export async function restoreParcelGeometry(args: {
  parcel: Parcel;
  historyId: number;
  actor: string;
  role: Role;
  reason: string;
}): Promise<void> {
  const { parcel, historyId, actor, role, reason } = args;
  const entry = await db.parcelGeomHistory.get(historyId);
  if (!entry || entry.parcelId !== parcel.id) throw new Error('Riwayat geometri tidak ditemukan.');
  const [all, site, settings] = await Promise.all([
    db.parcels.where('siteId').equals(parcel.siteId).toArray(),
    db.sites.get(parcel.siteId),
    getSettings(),
  ]);
  const draft: Parcel = { ...parcel, geometry: entry.geometry };
  const issues = validateParcelGeometry(draft, all, site, {
    warnPct: settings.overlapPctWarn,
    blockPct: settings.overlapPctBlock,
  });
  if (issues.some((i) => i.severity === 'error')) throw new GeometryValidationError(issues);
  const area = round(geometryArea(entry.geometry));
  const now = new Date().toISOString();
  await db.transaction('rw', [db.parcels, db.parcelGeomHistory], async () => {
    await db.parcelGeomHistory.add({
      parcelId: parcel.id,
      at: now,
      actor,
      role,
      reason,
      changeType: 'RESTORE',
      geometry: parcel.geometry,
      areaGeom: parcel.areaGeom,
    });
    await db.parcels.update(parcel.id, { geometry: entry.geometry, areaGeom: area, areaSurvey: area, updatedAt: now });
  });
  await logAudit({ actor, role, action: 'parcel.geometry.restore', entity: 'parcel', entityId: parcel.id, detail: `Restore geometri: ${reason}` });
}

function childGeometry(parent: Parcel, rect: [number, number, number, number]): Geometry | null {
  const inter = intersect(featureCollection([
    feature(parent.geometry) as Feature<Polygon | MultiPolygon>,
    bboxPolygon(rect) as Feature<Polygon>,
  ]));
  return inter ? normalizeGeometry(inter.geometry) : null;
}

export async function splitParcel(args: {
  parcel: Parcel;
  ratio: number;
  axis: 'vertical' | 'horizontal';
  actor: string;
  role: Role;
  reason: string;
}): Promise<Parcel[]> {
  const { parcel, ratio, axis, actor, role, reason } = args;
  const [minX, minY, maxX, maxY] = bbox(feature(parcel.geometry) as Feature<Polygon | MultiPolygon>) as [number, number, number, number];
  const r = Math.min(0.8, Math.max(0.2, ratio));
  const rects: [number, number, number, number][] = axis === 'vertical'
    ? [
      [minX, minY, minX + (maxX - minX) * r, maxY],
      [minX + (maxX - minX) * r, minY, maxX, maxY],
    ]
    : [
      [minX, minY, maxX, minY + (maxY - minY) * r],
      [minX, minY + (maxY - minY) * r, maxX, maxY],
    ];

  const geometries = rects.map((rect) => childGeometry(parcel, rect));
  if (geometries.some((g) => !g)) throw new Error('Split menghasilkan bidang kosong; ubah posisi split.');
  const childrenGeom = geometries as Geometry[];
  const issues = validateSplit(parcel, childrenGeom);
  if (issues.some((i) => i.severity === 'error')) throw new GeometryValidationError(issues);

  const total = childrenGeom.reduce((s, g) => s + geometryArea(g), 0);
  const docs = await db.documents.where('parcelId').equals(parcel.id).toArray();
  const now = new Date().toISOString();
  const children: Parcel[] = childrenGeom.map((geometry, i) => {
    const area = round(geometryArea(geometry));
    const share = total ? area / total : 0.5;
    return {
      ...parcel,
      id: uid('p-'),
      code: `${parcel.code}-${i === 0 ? 'A' : 'B'}`,
      geometry,
      areaGeom: area,
      areaSurvey: area,
      areaDoc: round(parcel.areaDoc * share),
      value: round(parcel.value * share, 1000),
      splitFrom: parcel.id,
      parentId: parcel.id,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
  });

  await db.transaction('rw', [db.parcels, db.parcelGeomHistory, db.statusHistory, db.documents], async () => {
    await db.parcelGeomHistory.add({
      parcelId: parcel.id, at: now, actor, role, reason,
      changeType: 'SPLIT', geometry: parcel.geometry, areaGeom: parcel.areaGeom,
    });
    await db.parcels.bulkPut(children);
    await db.parcels.update(parcel.id, { archived: true, updatedAt: now });
    for (const child of children) {
      await db.statusHistory.add({
        parcelId: child.id, from: null, to: child.status, at: now, actor,
        note: `Hasil split dari ${parcel.code}`,
      });
      for (const d of docs) {
        await db.documents.put({ ...d, id: uid('doc-'), parcelId: child.id, note: `Salinan dari ${parcel.code}` });
      }
    }
  });
  await logAudit({
    actor, role, action: 'parcel.split', entity: 'parcel', entityId: parcel.id,
    detail: `Split ${parcel.code} → ${children.map((c) => c.code).join(', ')} (${reason})`,
  });
  return children;
}

export async function mergeParcels(args: {
  parcels: Parcel[];
  actor: string;
  role: Role;
  reason: string;
  primaryId?: string;
}): Promise<Parcel> {
  const { parcels, actor, role, reason, primaryId } = args;
  const { issues, geometry } = validateMerge(parcels);
  if (issues.some((i) => i.severity === 'error')) throw new GeometryValidationError(issues);
  if (!geometry) throw new Error('Geometri hasil merge tidak tersedia.');

  const primary = parcels.find((p) => p.id === primaryId) ?? [...parcels].sort((a, b) => a.code.localeCompare(b.code))[0];
  const others = parcels.filter((p) => p.id !== primary.id);
  const area = round(geometryArea(geometry));
  const sumSurvey = parcels.reduce((s, p) => s + p.areaSurvey, 0);
  const sumDoc = parcels.reduce((s, p) => s + p.areaDoc, 0);
  const sumValue = parcels.reduce((s, p) => s + p.value, 0);
  const docs = await db.documents.where('parcelId').anyOf(parcels.map((p) => p.id)).toArray();
  const now = new Date().toISOString();

  await db.transaction('rw', [db.parcels, db.parcelGeomHistory, db.documents], async () => {
    await db.parcelGeomHistory.add({
      parcelId: primary.id, at: now, actor, role, reason,
      changeType: 'MERGE', geometry: primary.geometry, areaGeom: primary.areaGeom,
    });
    for (const other of others) {
      await db.parcelGeomHistory.add({
        parcelId: other.id, at: now, actor, role, reason,
        changeType: 'MERGE', geometry: other.geometry, areaGeom: other.areaGeom,
      });
      await db.parcels.update(other.id, { archived: true, mergedInto: primary.id, updatedAt: now });
    }
    await db.parcels.update(primary.id, {
      geometry,
      areaGeom: area,
      areaSurvey: sumSurvey,
      areaDoc: sumDoc,
      value: sumValue,
      updatedAt: now,
    });
    const primaryTypes = new Set(docs.filter((d) => d.parcelId === primary.id).map((d) => d.type));
    for (const d of docs) {
      if (d.parcelId === primary.id || primaryTypes.has(d.type)) continue;
      await db.documents.put({ ...d, id: uid('doc-'), parcelId: primary.id, note: `Digabung dari ${d.parcelId}` });
      primaryTypes.add(d.type);
    }
  });
  await logAudit({
    actor, role, action: 'parcel.merge', entity: 'parcel', entityId: primary.id,
    detail: `Merge ${parcels.map((p) => p.code).join(', ')} → ${primary.code} (${reason})`,
  });
  return { ...primary, geometry, areaGeom: area, areaSurvey: sumSurvey, areaDoc: sumDoc, value: sumValue };
}

export async function uploadDocument(args: {
  parcel: Parcel;
  type: string;
  file: File;
  actor: string;
  role: Role;
  note?: string;
}): Promise<DocumentRec> {
  const { parcel, type, file, actor, role, note } = args;
  const existing = await db.documents.where('parcelId').equals(parcel.id).filter((d) => d.type === type).toArray();
  const version = existing.reduce((m, d) => Math.max(m, d.version), 0) + 1;
  let sha256: string | undefined;
  try {
    const buf = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    sha256 = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch { /* hash optional */ }
  const rec: DocumentRec = {
    id: uid('doc-'),
    parcelId: parcel.id,
    type,
    version,
    status: 'uploaded',
    fileName: file.name,
    mime: file.type || 'application/octet-stream',
    size: file.size,
    blob: file,
    uploadedAt: new Date().toISOString(),
    uploadedBy: actor,
    note,
    sha256,
  };
  await db.documents.put(rec);
  if (sha256) {
    const dup = await db.documents.filter((d) => d.id !== rec.id && d.sha256 === sha256).first();
    if (dup) {
      await logAudit({ actor, role, action: 'document.duplicate', entity: 'document', entityId: rec.id, detail: `File identik dengan ${dup.id}` });
    }
  }
  await logAudit({
    actor, role, action: 'document.upload', entity: 'document', entityId: rec.id,
    detail: `${type} v${version} untuk ${parcel.code}`,
  });
  return rec;
}

export async function setDocumentStatus(args: {
  doc: DocumentRec;
  status: DocStatus;
  actor: string;
  role: Role;
}): Promise<void> {
  const { doc, status, actor, role } = args;
  await db.documents.update(doc.id, { status });
  await logAudit({
    actor, role, action: `document.${status}`, entity: 'document', entityId: doc.id,
    detail: `${doc.type} v${doc.version}`,
  });
}

export async function deleteDocument(args: { doc: DocumentRec; actor: string; role: Role }): Promise<void> {
  await db.documents.delete(args.doc.id);
  await logAudit({
    actor: args.actor, role: args.role, action: 'document.delete', entity: 'document', entityId: args.doc.id,
    detail: `${args.doc.type} v${args.doc.version}`,
  });
}

export async function resolveIssue(issueId: string, actor: string, role: Role): Promise<void> {
  await db.issues.update(issueId, { status: 'resolved' });
  await logAudit({ actor, role, action: 'issue.resolve', entity: 'issue', entityId: issueId });
}
