import { db, logAudit } from './db';
import { progressForStatus } from './constants';
import { geometryArea, uid } from './geo';
import { featureToAttributes, type ParsedFeature } from './importers';
import type { ChangeType, DatasetChange, DatasetVersion, Geometry, Owner, Parcel, Role } from './types';

function sameRing(a: number[][], b: number[][], eps = 1e-9): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i][0] - b[i][0]) > eps || Math.abs(a[i][1] - b[i][1]) > eps) return false;
  }
  return true;
}

function samePolygon(a: number[][][], b: number[][][], eps = 1e-9): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!sameRing(a[i], b[i], eps)) return false;
  }
  return true;
}

function sameGeometry(a?: Geometry, b?: Geometry, eps = 1e-9): boolean {
  if (!a || !b || a.type !== b.type) return false;
  if (a.type === 'Polygon' && b.type === 'Polygon') return samePolygon(a.coordinates, b.coordinates, eps);
  if (a.type === 'MultiPolygon' && b.type === 'MultiPolygon') {
    if (a.coordinates.length !== b.coordinates.length) return false;
    for (let i = 0; i < a.coordinates.length; i++) {
      if (!samePolygon(a.coordinates[i], b.coordinates[i], eps)) return false;
    }
    return true;
  }
  return false;
}

function attrDiff(oldParcel: Parcel, attrs: ReturnType<typeof featureToAttributes>): Record<string, unknown> {
  const diff: Record<string, unknown> = {};
  if (attrs.ownerName && attrs.ownerName !== oldParcel.ownerName) diff.ownerName = attrs.ownerName;
  if (attrs.village && attrs.village !== oldParcel.village) diff.village = attrs.village;
  if (attrs.district && attrs.district !== oldParcel.district) diff.district = attrs.district;
  if (attrs.certNo && attrs.certNo !== oldParcel.certNo) diff.certNo = attrs.certNo;
  if (attrs.rightType && attrs.rightType !== oldParcel.rightType) diff.rightType = attrs.rightType;
  if (typeof attrs.areaDoc === 'number' && Math.abs(attrs.areaDoc - oldParcel.areaDoc) > 0.5) diff.areaDoc = attrs.areaDoc;
  return diff;
}

export async function createDraftFromImport(args: {
  siteId: string;
  sourceName: string;
  features: ParsedFeature[];
  actor: string;
  role: Role;
}): Promise<DatasetVersion> {
  const { siteId, sourceName, features, actor, role } = args;

  const existing = await db.parcels.where('siteId').equals(siteId).toArray();
  const byCode = new Map(existing.filter((p) => !p.archived).map((p) => [p.code.trim().toLowerCase(), p]));
  const fileCodes = new Map<string, number>();
  for (const f of features) {
    const k = f.code.trim().toLowerCase();
    fileCodes.set(k, (fileCodes.get(k) ?? 0) + 1);
  }

  // drop previous drafts for this site
  const drafts = await db.datasetVersions.where('siteId').equals(siteId).filter((v) => v.status === 'draft').toArray();
  for (const d of drafts) {
    await db.datasetChanges.where('versionId').equals(d.id).delete();
    await db.datasetVersions.delete(d.id);
  }

  const versions = await db.datasetVersions.where('siteId').equals(siteId).toArray();
  const versionNo = versions.reduce((m, v) => Math.max(m, v.versionNo), 0) + 1;
  const versionId = uid('ds-');
  const now = new Date().toISOString();
  const changes: DatasetChange[] = [];
  const stats = { new: 0, geometry: 0, attribute: 0, missing: 0, conflict: 0, unchanged: 0 };
  const seen = new Set<string>();

  for (const f of features) {
    const key = f.code.trim().toLowerCase();
    if ((fileCodes.get(key) ?? 0) > 1) {
      if (!seen.has(key)) {
        stats.conflict++;
        seen.add(key);
      }
      changes.push({
        versionId,
        parcelId: byCode.get(key)?.id ?? null,
        code: f.code,
        changeType: 'CONFLICT',
        decision: 'pending',
        newData: { code: f.code, geometry: f.geometry, areaGeom: f.areaGeom ? Math.round(f.areaGeom) : undefined },
        note: 'Kode/NIB muncul lebih dari sekali di file.',
      });
      continue;
    }

    const old = byCode.get(key);
    const attrs = featureToAttributes(f);

    if (!old) {
      if (!f.geometry) {
        stats.conflict++;
        changes.push({
          versionId,
          parcelId: null,
          code: f.code,
          changeType: 'CONFLICT',
          decision: 'pending',
          newData: { code: f.code },
          note: 'Baris tanpa geometri: persil baru memerlukan polygon (SHP/GeoJSON).',
        });
        continue;
      }
      stats.new++;
      changes.push({
        versionId,
        parcelId: null,
        code: f.code,
        changeType: 'NEW',
        decision: 'accept',
        newData: {
          code: f.code,
          geometry: f.geometry,
          areaGeom: f.areaGeom ? Math.round(f.areaGeom) : undefined,
          areaSurvey: f.areaGeom ? Math.round(f.areaGeom) : undefined,
          ...attrs,
        },
      });
      continue;
    }

    const geometryChanged = f.geometry ? !sameGeometry(old.geometry, f.geometry) : false;
    const diff = attrDiff(old, attrs);

    if (geometryChanged) {
      stats.geometry++;
      changes.push({
        versionId,
        parcelId: old.id,
        code: f.code,
        changeType: 'GEOMETRY',
        decision: 'accept',
        oldData: { geometry: old.geometry, areaGeom: old.areaGeom, areaSurvey: old.areaSurvey },
        newData: {
          code: f.code,
          geometry: f.geometry,
          areaGeom: f.areaGeom ? Math.round(f.areaGeom) : undefined,
          ...diff,
        },
        areaDelta: f.areaGeom ? Math.round(f.areaGeom - old.areaGeom) : 0,
      });
      continue;
    }

    if (Object.keys(diff).length) {
      stats.attribute++;
      changes.push({
        versionId,
        parcelId: old.id,
        code: f.code,
        changeType: 'ATTRIBUTE',
        decision: 'accept',
        oldData: {
          ownerName: old.ownerName,
          village: old.village,
          district: old.district,
          certNo: old.certNo,
          rightType: old.rightType,
          areaDoc: old.areaDoc,
        },
        newData: { code: f.code, ...diff },
      });
      continue;
    }

    stats.unchanged++;
    changes.push({
      versionId,
      parcelId: old.id,
      code: f.code,
      changeType: 'UNCHANGED',
      decision: 'reject',
      newData: { code: f.code, geometry: old.geometry },
    });
  }

  for (const old of existing) {
    if (old.archived) continue;
    if (fileCodes.has(old.code.trim().toLowerCase())) continue;
    stats.missing++;
    changes.push({
      versionId,
      parcelId: old.id,
      code: old.code,
      changeType: 'MISSING',
      decision: 'accept',
      oldData: { archived: false, geometry: old.geometry },
      newData: {},
      note: 'Tidak ada di file — akan diarsipkan, bukan dihapus.',
    });
  }

  const version: DatasetVersion = {
    id: versionId,
    siteId,
    versionNo,
    status: 'draft',
    sourceName,
    createdAt: now,
    createdBy: actor,
    stats,
    note: stats.missing > existing.length * 0.5
      ? 'Banyak bidang tidak ditemukan di file. Periksa apakah file berasal dari site yang benar; perubahan "hilang" default ditolak.'
      : undefined,
  };

  if (stats.missing > existing.length * 0.5) {
    for (const c of changes) {
      if (c.changeType === 'MISSING') {
        c.decision = 'reject';
        c.note = 'Default ditolak: sebagian besar bidang tidak ada di file (kemungkinan beda site).';
      }
    }
  }

  await db.transaction('rw', [db.datasetVersions, db.datasetChanges], async () => {
    await db.datasetVersions.put(version);
    await db.datasetChanges.bulkAdd(changes);
  });
  await logAudit({ actor, role, action: 'dataset.draft', entity: 'datasetVersion', entityId: versionId, detail: `Draft v${versionNo}: ${sourceName}` });
  return version;
}

export async function setDecision(changeId: number, decision: 'accept' | 'reject'): Promise<void> {
  await db.datasetChanges.update(changeId, { decision });
}

export async function setAllDecisions(versionId: string, decision: 'accept' | 'reject'): Promise<void> {
  const changes = await db.datasetChanges.where('versionId').equals(versionId).toArray();
  await db.transaction('rw', db.datasetChanges, async () => {
    for (const c of changes) {
      if (c.changeType === 'UNCHANGED' || c.changeType === 'CONFLICT') continue;
      await db.datasetChanges.update(c.id!, { decision });
    }
  });
}

async function ensureOwner(name: string, parcel: Parcel): Promise<Owner> {
  const existing = await db.owners.filter((o) => o.name.toLowerCase() === name.toLowerCase()).first();
  if (existing) return existing;
  const owner: Owner = { id: uid('owner-'), name, type: 'individu', nikMasked: '—' };
  await db.owners.put(owner);
  parcel.ownerId = owner.id;
  return owner;
}

export async function publishVersion(versionId: string, actor: string, role: Role): Promise<{ applied: number }> {
  const version = await db.datasetVersions.get(versionId);
  if (!version) throw new Error('Versi tidak ditemukan.');
  if (version.status !== 'draft') throw new Error('Hanya draft yang dapat dipublish.');

  const changes = await db.datasetChanges.where('versionId').equals(versionId).toArray();
  if (changes.some((c) => c.changeType === 'CONFLICT' && c.decision === 'pending')) {
    throw new Error('Masih ada konflik yang belum diputuskan.');
  }

  const now = new Date().toISOString();
  let applied = 0;

  await db.transaction('rw', [db.parcels, db.owners, db.datasetVersions, db.datasetChanges, db.issues], async () => {
    for (const change of changes) {
      if (change.decision !== 'accept' || change.changeType === 'UNCHANGED') continue;
      const parcel = change.parcelId ? await db.parcels.get(change.parcelId) : undefined;

      if (change.changeType === 'NEW') {
        const geom = change.newData.geometry;
        if (!geom) continue;
        const areaGeom = change.newData.areaGeom ?? Math.round(geometryArea(geom));
        const newParcel: Parcel = {
          id: uid('p-'),
          siteId: version.siteId,
          code: change.code,
          certNo: String(change.newData.certNo ?? ''),
          rightType: String(change.newData.rightType ?? 'Lainnya'),
          ownerId: '',
          ownerName: String(change.newData.ownerName ?? 'Pemilik tidak tercatat'),
          village: String(change.newData.village ?? ''),
          district: String(change.newData.district ?? ''),
          areaDoc: Number(change.newData.areaDoc ?? 0),
          areaSurvey: Number(change.newData.areaSurvey ?? areaGeom),
          areaGeom,
          status: 'IDENTIFIKASI',
          progress: progressForStatus('IDENTIFIKASI'),
          value: 0,
          geometry: geom,
          geomSource: 'Import SHP',
          accuracy: 0.5,
          createdAt: now,
          updatedAt: now,
        };
        const owner = await ensureOwner(newParcel.ownerName, newParcel);
        newParcel.ownerId = owner.id;
        await db.parcels.put(newParcel);
        applied++;
        continue;
      }

      if (!parcel) continue;

      if (change.changeType === 'GEOMETRY') {
        const geom = change.newData.geometry;
        if (!geom) continue;
        const areaGeom = change.newData.areaGeom ?? Math.round(geometryArea(geom));
        await db.parcels.update(parcel.id, {
          geometry: geom,
          areaGeom,
          areaSurvey: areaGeom,
          ...(change.newData.areaDoc ? { areaDoc: Number(change.newData.areaDoc) } : {}),
          updatedAt: now,
        });
        applied++;
      } else if (change.changeType === 'ATTRIBUTE') {
        const patch: Partial<Parcel> = { updatedAt: now };
        if (change.newData.ownerName) patch.ownerName = String(change.newData.ownerName);
        if (change.newData.village) patch.village = String(change.newData.village);
        if (change.newData.district) patch.district = String(change.newData.district);
        if (change.newData.certNo) patch.certNo = String(change.newData.certNo);
        if (change.newData.rightType) patch.rightType = String(change.newData.rightType);
        if (typeof change.newData.areaDoc === 'number') patch.areaDoc = change.newData.areaDoc;
        await db.parcels.update(parcel.id, patch);
        applied++;
      } else if (change.changeType === 'MISSING') {
        await db.parcels.update(parcel.id, { archived: true, updatedAt: now });
        applied++;
      }
    }

    const published = await db.datasetVersions.where('siteId').equals(version.siteId).toArray();
    for (const v of published) {
      if (v.id !== versionId && v.status === 'published') {
        await db.datasetVersions.update(v.id, { status: 'archived' });
      }
    }
    await db.datasetVersions.update(versionId, { status: 'published', publishedAt: now, publishedBy: actor });
  });

  await logAudit({ actor, role, action: 'dataset.publish', entity: 'datasetVersion', entityId: versionId, detail: `Publish v${version.versionNo} (${applied} perubahan)` });
  return { applied };
}

export async function rollbackVersion(versionId: string, actor: string, role: Role): Promise<void> {
  const version = await db.datasetVersions.get(versionId);
  if (!version) throw new Error('Versi tidak ditemukan.');
  if (version.status !== 'published') throw new Error('Hanya versi terbit yang dapat di-rollback.');

  const changes = await db.datasetChanges.where('versionId').equals(versionId).toArray();
  const now = new Date().toISOString();

  await db.transaction('rw', [db.parcels, db.datasetVersions], async () => {
    for (const change of changes) {
      if (change.decision !== 'accept' || change.changeType === 'UNCHANGED') continue;
      if (change.changeType === 'NEW') {
        if (change.parcelId) await db.parcels.delete(change.parcelId);
        else {
          const created = await db.parcels.filter((p) => p.code === change.code && p.siteId === version.siteId).first();
          if (created) await db.parcels.delete(created.id);
        }
      } else if (change.parcelId) {
        if (change.changeType === 'GEOMETRY') {
          await db.parcels.update(change.parcelId, {
            geometry: change.oldData?.geometry!,
            areaGeom: change.oldData?.areaGeom ?? 0,
            areaSurvey: change.oldData?.areaSurvey ?? 0,
            updatedAt: now,
          });
        } else if (change.changeType === 'ATTRIBUTE') {
          await db.parcels.update(change.parcelId, {
            ownerName: change.oldData?.ownerName,
            village: change.oldData?.village,
            district: change.oldData?.district,
            certNo: change.oldData?.certNo,
            rightType: change.oldData?.rightType,
            areaDoc: change.oldData?.areaDoc,
            updatedAt: now,
          });
        } else if (change.changeType === 'MISSING') {
          await db.parcels.update(change.parcelId, { archived: false, updatedAt: now });
        }
      }
    }

    await db.datasetVersions.update(versionId, { status: 'archived' });
    const previous = await db.datasetVersions
      .where('siteId').equals(version.siteId)
      .filter((v) => v.id !== versionId && v.status === 'archived' && Boolean(v.publishedAt))
      .toArray();
    previous.sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
    if (previous[0]) await db.datasetVersions.update(previous[0].id, { status: 'published' });
  });

  await logAudit({ actor, role, action: 'dataset.rollback', entity: 'datasetVersion', entityId: versionId, detail: `Rollback v${version.versionNo}` });
}

export function changeLabel(t: ChangeType): string {
  return {
    NEW: 'Baru',
    GEOMETRY: 'Geometri berubah',
    ATTRIBUTE: 'Atribut berubah',
    MISSING: 'Hilang dari file',
    CONFLICT: 'Konflik',
    UNCHANGED: 'Tidak berubah',
  }[t];
}
