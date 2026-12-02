import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  AppUser,
  AuditEntry,
  DatasetChange,
  DatasetVersion,
  DocumentRec,
  ImportIssue,
  Issue,
  Owner,
  Parcel,
  ParcelGeomHistory,
  ReferenceLayer,
  Site,
  StatusHistory,
  Target,
} from './types';

export class MineGisDB extends Dexie {
  sites!: Table<Site, string>;
  owners!: Table<Owner, string>;
  parcels!: Table<Parcel, string>;
  statusHistory!: Table<StatusHistory, number>;
  documents!: Table<DocumentRec, string>;
  datasetVersions!: Table<DatasetVersion, string>;
  datasetChanges!: Table<DatasetChange, number>;
  targets!: Table<Target, string>;
  issues!: Table<Issue, string>;
  audit!: Table<AuditEntry, number>;
  users!: Table<AppUser, string>;
  parcelGeomHistory!: Table<ParcelGeomHistory, number>;
  referenceLayers!: Table<ReferenceLayer, string>;
  importIssues!: Table<ImportIssue, number>;
  settings!: Table<{ key: string; value: unknown }, string>;
  appState!: Table<{ key: string; value: unknown }, string>;

  constructor() {
    super('minegis');
    this.version(1).stores({
      sites: 'id, code, name',
      owners: 'id, name, type',
      parcels: 'id, siteId, code, status, ownerId, updatedAt',
      statusHistory: '++id, parcelId, at, to',
      documents: 'id, parcelId, type, status, uploadedAt',
      datasetVersions: 'id, siteId, versionNo, status, publishedAt',
      datasetChanges: '++id, versionId, parcelId, changeType, decision',
      targets: 'id, siteId, period',
      issues: 'id, parcelId, type, status',
      audit: '++id, at, action, entity, entityId',
      users: 'id, role, email',
      appState: 'key',
    });
    this.version(2).stores({
      parcelGeomHistory: '++id, parcelId, at, changeType',
      referenceLayers: 'id, kind, visible',
      importIssues: '++id, versionId, severity',
      settings: 'key',
    });
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  stalledDays: 35,
  overlapPctWarn: 0.5,
  overlapPctBlock: 5,
  enforceDocs: true,
  datasetStaleDays: 30,
  targetProration: true,
};

export async function getSettings(): Promise<AppSettings> {
  const row = await db.settings.get('app');
  return { ...DEFAULT_SETTINGS, ...(row?.value as Partial<AppSettings> | undefined) };
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const next = { ...(await getSettings()), ...patch };
  await db.settings.put({ key: 'app', value: next });
  return next;
}

export async function ensureSettings(): Promise<void> {
  const row = await db.settings.get('app');
  if (!row) await db.settings.put({ key: 'app', value: DEFAULT_SETTINGS });
}

export const db = new MineGisDB();

export async function getState<T>(key: string, fallback: T): Promise<T> {
  const row = await db.appState.get(key);
  return (row?.value as T) ?? fallback;
}

export async function setState(key: string, value: unknown): Promise<void> {
  await db.appState.put({ key, value });
}

export async function logAudit(entry: Omit<AuditEntry, 'id' | 'at'> & { at?: string }): Promise<void> {
  await db.audit.add({ ...entry, at: entry.at ?? new Date().toISOString() });
}

export async function resetDatabase(): Promise<void> {
  await db.delete();
  await db.open();
}
