export type Role = 'executive' | 'pmo' | 'steward' | 'surveyor' | 'admin';

export type PageId = 'dashboard' | 'map' | 'shp' | 'docs' | 'users' | 'audit' | 'settings';

export type ParcelStatus =
  | 'IDENTIFIKASI'
  | 'SOSIALISASI'
  | 'INVENTARISASI'
  | 'PENILAIAN'
  | 'MUSYAWARAH'
  | 'PEMBAYARAN'
  | 'PELEPASAN'
  | 'SELESAI'
  | 'BERMASALAH'
  | 'DITUNDA'
  | 'DIBATALKAN';

export type Geometry =
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] };

export interface Site {
  id: string;
  code: string;
  name: string;
  color: string;
  center: [number, number];
  targetArea: number;
  targetCount: number;
  geometry?: Geometry;
}

export interface Owner {
  id: string;
  name: string;
  type: 'individu' | 'badan';
  nikMasked: string;
  phone?: string;
}

export interface Parcel {
  id: string;
  siteId: string;
  code: string;
  certNo: string;
  rightType: string;
  ownerId: string;
  ownerName: string;
  village: string;
  district: string;
  areaDoc: number;
  areaSurvey: number;
  areaGeom: number;
  status: ParcelStatus;
  progress: number;
  value: number;
  geometry: Geometry;
  geomSource: string;
  accuracy: number;
  archived?: boolean;
  parentId?: string;
  mergedInto?: string;
  splitFrom?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StatusHistory {
  id?: number;
  parcelId: string;
  from: ParcelStatus | null;
  to: ParcelStatus;
  at: string;
  actor: string;
  note?: string;
}

export type DocStatus = 'uploaded' | 'verified' | 'approved';

export interface DocumentRec {
  id: string;
  parcelId: string;
  type: string;
  version: number;
  status: DocStatus;
  fileName: string;
  mime: string;
  size: number;
  blob?: Blob;
  uploadedAt: string;
  uploadedBy: string;
  note?: string;
  sha256?: string;
}

export type DatasetStatus = 'draft' | 'published' | 'archived';

export interface DatasetStats {
  new: number;
  geometry: number;
  attribute: number;
  missing: number;
  conflict: number;
  unchanged: number;
}

export interface DatasetVersion {
  id: string;
  siteId: string;
  versionNo: number;
  status: DatasetStatus;
  sourceName: string;
  createdAt: string;
  createdBy: string;
  publishedAt?: string;
  publishedBy?: string;
  stats: DatasetStats;
  note?: string;
}

export type ChangeType = 'NEW' | 'GEOMETRY' | 'ATTRIBUTE' | 'MISSING' | 'CONFLICT' | 'UNCHANGED';

export interface DatasetChange {
  id?: number;
  versionId: string;
  parcelId: string | null;
  code: string;
  changeType: ChangeType;
  decision: 'accept' | 'reject' | 'pending';
  oldData?: Partial<Parcel> | null;
  newData: Partial<Parcel> & { geometry?: Geometry };
  areaDelta?: number;
  note?: string;
}

export interface Target {
  id: string;
  siteId: string;
  period: string;
  targetArea: number;
  targetCount: number;
}

export type IssueType = 'STALLED' | 'DOC_MISSING' | 'AREA_MISMATCH' | 'DISPUTE' | 'DATASET_STALE';

export interface Issue {
  id: string;
  parcelId: string | null;
  type: IssueType;
  severity: 'low' | 'medium' | 'high';
  status: 'open' | 'resolved';
  detail: string;
  createdAt: string;
}

export interface AuditEntry {
  id?: number;
  at: string;
  actor: string;
  role: Role;
  action: string;
  entity: string;
  entityId?: string;
  detail?: string;
}

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  siteIds: string[] | 'all';
  active: boolean;
  lastActiveAt?: string;
}

export type GeomChangeType = 'EDIT' | 'SPLIT' | 'MERGE' | 'RESTORE';

export interface ParcelGeomHistory {
  id?: number;
  parcelId: string;
  at: string;
  actor: string;
  role: Role;
  reason: string;
  changeType: GeomChangeType;
  geometry: Geometry;
  areaGeom: number;
  note?: string;
}

export interface ReferenceLayer {
  id: string;
  name: string;
  kind: 'geojson' | 'kml';
  data: unknown;
  visible: boolean;
  color: string;
  createdAt: string;
}

export interface AppSettings {
  stalledDays: number;
  overlapPctWarn: number;
  overlapPctBlock: number;
  enforceDocs: boolean;
  datasetStaleDays: number;
  targetProration: boolean;
}

export interface ImportIssue {
  id?: number;
  versionId: string;
  severity: 'info' | 'warn' | 'error';
  code: string;
  message: string;
  parcelCode?: string;
}
