import { jsPDF } from 'jspdf';
import { pointOnFeature } from '@turf/turf';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { DEFAULT_SETTINGS, db, setState } from './db';
import { DOC_RULES, DOC_TYPES, progressForStatus } from './constants';
import { geometryArea, normalizeGeometry } from './geo';
import type {
  AppUser,
  AuditEntry,
  DatasetVersion,
  DocumentRec,
  Geometry,
  Issue,
  Owner,
  Parcel,
  ParcelStatus,
  ReferenceLayer,
  Site,
  StatusHistory,
  Target,
} from './types';

const DAY = 86_400_000;
const now = Date.now();
const seedStart = new Date('2026-01-05T08:00:00+08:00').getTime();

function mulberry32(seed: number): () => number {
  return function next() {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
const rnd = mulberry32(20261127);

function iso(ms: number): string {
  return new Date(ms).toISOString();
}
function rand(min: number, max: number): number {
  return min + rnd() * (max - min);
}
function pick<T>(arr: T[]): T {
  return arr[Math.floor(rnd() * arr.length)];
}
function randDate(start = seedStart, end = now): number {
  return start + rnd() * Math.max(1, end - start);
}
function round(n: number, step = 1): number {
  return Math.round(n / step) * step;
}

const MAIN_FLOW: ParcelStatus[] = [
  'IDENTIFIKASI',
  'SOSIALISASI',
  'INVENTARISASI',
  'PENILAIAN',
  'MUSYAWARAH',
  'PEMBAYARAN',
  'PELEPASAN',
  'SELESAI',
];

const SHP_STATUS_PLAN: ParcelStatus[] = [
  'IDENTIFIKASI', 'SOSIALISASI', 'INVENTARISASI', 'PENILAIAN', 'MUSYAWARAH',
  'PEMBAYARAN', 'PELEPASAN', 'SELESAI', 'BERMASALAH', 'DITUNDA',
];

const OWNER_NAMES = [
  'Rahmat Hidayat', 'Siti Aminah', 'Ahmad Syarif', 'Nur Aisyah', 'Budi Santoso',
  'Dewi Lestari', 'H. Abdul Muis', 'Hj. Mariam', 'Joko Susilo', 'Rina Wati',
  'Agus Setiawan', 'Fitri Handayani', 'Muhammad Iqbal', 'Yuliana', 'Hendri',
  'Sari Dewi', 'Anton Wijaya', 'Nurul Hidayah', 'Rudi Hartono', 'Mega Sari',
  'PT Karya Tani Lestari', 'CV Borneo Hijau', 'Koperasi Sawit Makmur', 'PT Penajam Agro',
  'Andi Firmansyah', 'Sri Wahyuni',
];

const SITES: Site[] = [
  { id: 'site-a', code: 'KEC-NUHA', name: 'Nuha', color: '#166534', center: [121.28, -2.70], targetArea: 0, targetCount: 0 },
  { id: 'site-b', code: 'KEC-TOWUTI', name: 'Towuti', color: '#0f766e', center: [121.52, -2.68], targetArea: 0, targetCount: 0 },
  { id: 'site-c', code: 'KEC-WASUPONDA', name: 'Wasuponda', color: '#b45309', center: [121.18, -2.55], targetArea: 0, targetCount: 0 },
];

const PENAJAM_VILLAGES: Record<string, string[]> = {
  Babulu: ['Babulu Darat', 'Babulu Laut', 'Gunung Intan', 'Rintik', 'Sri Raharja', 'Sumber Sari'],
  Waru: ['Waru', 'Api-Api', 'Bangun Mulya', 'Sesulu', 'Tanjung Tengah', 'Kerta Bumi'],
  Penajam: ['Penajam', 'Nenang', 'Nipah-Nipah', 'Tanjung Tengah', 'Giri Purwa', 'Bukit Subur'],
  Sepaku: ['Sepaku', 'Pemaluan', 'Bukit Raya', 'Sukaraja', 'Argo Mulyo', 'Tengin Baru'],
};

const SITE_COLORS = ['#166534', '#0f766e', '#b45309', '#6d28d9'];

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function titleCase(name: string): string {
  return name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

interface KebunFeature {
  type: 'Feature';
  properties: { KODE: string; KECAMATAN: string; LUAS_M2: number; SITE: string; DESA?: string };
  geometry: Polygon | MultiPolygon;
}

async function loadPenajamData(): Promise<{ sites: Site[]; refs: ReferenceLayer[]; kebun: KebunFeature[] }> {
  try {
    const base = import.meta.env.BASE_URL || '/';
    const get = async (file: string) => {
      const res = await fetch(`${base}data/penajam/${file}`);
      if (!res.ok) throw new Error(`Gagal memuat ${file}`);
      return res.json();
    };
    const [kec, pemukiman, kebun, ladang, adminLines, sungai, persilKebun] = await Promise.all([
      get('kecamatan.geojson'),
      get('pemukiman.geojson'),
      get('kebun.geojson'),
      get('ladang.geojson'),
      get('batas_admin_ln.geojson'),
      get('sungai.geojson'),
      get('persil_kebun.geojson').catch(() => ({ features: [] })),
    ]);
    const features = (kec.features ?? []) as Feature<Polygon | MultiPolygon>[];
    const sites: Site[] = features.map((f, i) => {
      const rawName = String(f.properties?.NAMOBJ ?? `Kecamatan ${i + 1}`);
      const name = titleCase(rawName);
      const geometry = normalizeGeometry(f.geometry) ?? undefined;
      let center: [number, number] = [0, 0];
      try {
        const p = pointOnFeature(f);
        center = [p.geometry.coordinates[0], p.geometry.coordinates[1]];
      } catch { /* fallback below */ }
      return {
        id: `site-${slugify(rawName)}`,
        code: `KEC-${rawName.toUpperCase().replace(/\s+/g, '')}`,
        name,
        color: SITE_COLORS[i % SITE_COLORS.length],
        center,
        targetArea: 0,
        targetCount: 0,
        geometry,
      };
    });
    const allRefs: ReferenceLayer[] = [
      { id: 'ref-penajam-pemukiman', name: 'Permukiman (RBI)', kind: 'geojson', data: pemukiman, visible: false, color: '#be123c', createdAt: new Date().toISOString() },
      { id: 'ref-penajam-kebun', name: 'Kebun (EEST/RBI 50K)', kind: 'geojson', data: kebun, visible: false, color: '#166534', createdAt: new Date().toISOString() },
      { id: 'ref-penajam-ladang', name: 'Ladang (EEST/RBI 50K)', kind: 'geojson', data: ladang, visible: false, color: '#a16207', createdAt: new Date().toISOString() },
      { id: 'ref-penajam-batas', name: 'Batas Administrasi (RBI)', kind: 'geojson', data: adminLines, visible: false, color: '#1d4ed8', createdAt: new Date().toISOString() },
      { id: 'ref-penajam-sungai', name: 'Sungai (RBI)', kind: 'geojson', data: sungai, visible: false, color: '#0e7490', createdAt: new Date().toISOString() },
    ];
    const refs = allRefs.filter((r) => (r.data as { features?: unknown[] })?.features?.length);
    return {
      sites: sites.filter((s) => s.geometry),
      refs,
      kebun: (persilKebun.features ?? []) as KebunFeature[],
    };
  } catch {
    return { sites: [], refs: [], kebun: [] };
  }
}

const UNKNOWN_OWNER: Owner = {
  id: 'owner-unknown',
  name: 'Belum terdata',
  type: 'individu',
  nikMasked: '—',
};

/**
 * Real kebun polygons (EEST/RBI 50K) are the source of truth.
 * `complete` adds operational fields (owner, status, documents) without
 * changing the source geometry, KODE, KECAMATAN, LUAS_M2, or SUMBER.
 */
function buildKebunParcels(args: {
  sites: Site[];
  features: KebunFeature[];
  owners: Owner[];
  docBlobs?: Map<string, Blob>;
  complete?: boolean;
}): { parcels: Parcel[]; history: StatusHistory[]; documents: DocumentRec[]; issues: Issue[] } {
  const { sites, features, complete = false } = args;
  const owners = args.owners.length ? args.owners : [UNKNOWN_OWNER];
  const parcels: Parcel[] = [];
  const history: StatusHistory[] = [];
  const documents: DocumentRec[] = [];
  const issues: Issue[] = [];

  features.forEach((f, idx) => {
    const geometry = normalizeGeometry(f.geometry);
    if (!geometry) return;
    const kecName = titleCase(f.properties.KECAMATAN);
    const site = sites.find((s) => s.id === f.properties.SITE)
      ?? sites.find((s) => s.name === kecName);
    if (!site) return;
    const areaGeom = round(geometryArea(geometry));
    if (areaGeom < 100) return;

    const sourceArea = Number(f.properties.LUAS_M2);
    const areaDoc = complete && Number.isFinite(sourceArea) && sourceArea > 0 ? round(sourceArea) : areaGeom;
    const villages = PENAJAM_VILLAGES[site.name] ?? ['Belum terdata'];
    const c = centroidOf(geometry);
    const angle = Math.atan2(c[1] - site.center[1], c[0] - site.center[0]);
    const sector = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * villages.length) % villages.length;
    const fallbackVillage = villages[sector] ?? 'Belum terdata';
    const village = complete ? (f.properties.DESA?.trim() || fallbackVillage) : fallbackVillage;

    const status: ParcelStatus = complete ? SHP_STATUS_PLAN[idx % SHP_STATUS_PLAN.length] : 'IDENTIFIKASI';
    const owner = complete
      ? owners[idx % owners.length]
      : owners.find((o) => o.id === UNKNOWN_OWNER.id) ?? UNKNOWN_OWNER;
    const createdAtMs = complete ? randDate(seedStart, seedStart + DAY * 120) : now - DAY * 18;
    const updatedAtMs = complete
      ? (idx % 6 === 0
        ? now - DAY * 90
        : status === 'SELESAI' || status === 'PELEPASAN'
          ? now - DAY * rand(2, 30)
          : now - DAY * rand(1, 45))
      : now - DAY * 12;
    const createdAt = iso(createdAtMs);
    const updatedAt = iso(updatedAtMs);

    const parcel: Parcel = {
      id: `kebun-${slugify(f.properties.KODE)}`,
      siteId: site.id,
      code: f.properties.KODE,
      certNo: complete ? `SHM ${Math.floor(rand(1000, 9999))}/${village}` : '—',
      rightType: complete ? (idx % 6 === 0 ? pick(['SHGB', 'Girik']) : 'SHM') : 'Lainnya',
      ownerId: owner.id,
      ownerName: owner.name,
      village,
      district: site.name,
      areaDoc,
      areaSurvey: areaGeom,
      areaGeom,
      status,
      progress: progressForStatus(status),
      value: complete ? round(areaGeom * rand(80_000, 250_000), 1000) : 0,
      geometry,
      geomSource: complete ? 'SHP persil_kebun_penajam.zip (EEST/RBI 50K)' : 'EEST/RBI 50K (tutupan lahan)',
      accuracy: 5,
      createdAt,
      updatedAt,
    };
    parcels.push(parcel);

    if (complete) {
      history.push(...buildHistory(parcel, createdAt, updatedAt));
      const required = DOC_RULES[status];
      required.forEach((type, di) => {
        if (rnd() < 0.05) return;
        const version = rnd() < 0.14 ? 2 : 1;
        const st = rnd() < 0.72 ? 'approved' : rnd() < 0.6 ? 'verified' : 'uploaded';
        documents.push({
          id: `${parcel.id}-doc-${di}`,
          parcelId: parcel.id,
          type,
          version,
          status: st,
          fileName: `${type.replace(/[^a-zA-Z0-9]+/g, '_')}_${parcel.code.replace(/[^a-zA-Z0-9]+/g, '_')}.pdf`,
          mime: 'application/pdf',
          size: Math.round(rand(80_000, 1_200_000)),
          blob: args.docBlobs?.get(type),
          uploadedAt: iso(Math.max(createdAtMs, updatedAtMs - DAY * rand(1, 40))),
          uploadedBy: 'Data Steward',
          note: version === 2 ? 'Perbaikan hasil pemindaian' : undefined,
        });
      });

      if (status === 'BERMASALAH') {
        issues.push({
          id: `issue-${parcel.id}`,
          parcelId: parcel.id,
          type: 'DISPUTE',
          severity: 'high',
          status: 'open',
          detail: 'Sengketa batas dengan bidang tetangga; menunggu mediasi.',
          createdAt: iso(updatedAtMs),
        });
      }
      if (areaDoc > 0 && Math.abs(areaGeom - areaDoc) / areaDoc > 0.08) {
        issues.push({
          id: `issue-area-${parcel.id}`,
          parcelId: parcel.id,
          type: 'AREA_MISMATCH',
          severity: 'medium',
          status: 'open',
          detail: `Selisih luas dokumen vs geometri ${(Math.abs(areaGeom - areaDoc) / areaDoc * 100).toFixed(1)}%.`,
          createdAt: iso(updatedAtMs),
        });
      }
    } else {
      history.push({
        parcelId: parcel.id,
        from: null,
        to: status,
        at: createdAt,
        actor: 'Data Steward',
        note: `Bidang kebun ${idx + 1} diidentifikasi dari tutupan lahan EEST/RBI 50K`,
      });
    }
  });

  return { parcels, history, documents, issues };
}

function centroidOf(geometry: Geometry): [number, number] {
  const ring = geometry.type === 'Polygon' ? geometry.coordinates[0] : geometry.coordinates[0][0];
  let x = 0;
  let y = 0;
  for (const c of ring) { x += c[0]; y += c[1]; }
  return [x / ring.length, y / ring.length];
}

function makeSiteBoundary(cx: number, cy: number, rx: number, ry: number, n = 14): Feature<Polygon> {
  const coords: number[][] = [];
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2;
    const jitter = rand(0.78, 1.12);
    coords.push([cx + Math.cos(angle) * rx * jitter, cy + Math.sin(angle) * ry * jitter]);
  }
  coords.push(coords[0]);
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [coords] } };
}

function buildHistory(parcel: Parcel, createdAt: string, updatedAt: string): StatusHistory[] {
  const out: StatusHistory[] = [];
  const final = parcel.status;
  const branch = final === 'BERMASALAH' || final === 'DITUNDA' || final === 'DIBATALKAN';
  const end = new Date(updatedAt).getTime();
  const start = new Date(createdAt).getTime();
  const steps = branch ? MAIN_FLOW.slice(0, 5) : MAIN_FLOW.slice(0, MAIN_FLOW.indexOf(final) + 1);
  const span = Math.max(DAY * 10, end - start);
  const stepGap = span / Math.max(1, steps.length);

  for (let i = 0; i < steps.length; i++) {
    const at = Math.min(end, start + stepGap * i + rand(-DAY * 4, DAY * 4));
    out.push({
      parcelId: parcel.id,
      from: i === 0 ? null : steps[i - 1],
      to: steps[i],
      at: iso(Math.max(start, at)),
      actor: i < 3 ? 'Tim Survey' : 'Tim Akuisisi',
      note: i === 0 ? 'Pencatatan awal bidang' : undefined,
    });
  }
  if (branch) {
    out.push({
      parcelId: parcel.id,
      from: steps[steps.length - 1],
      to: final,
      at: iso(end),
      actor: 'Tim Akuisisi',
      note: final === 'BERMASALAH' ? 'Sengketa batas dengan pemilik tetangga' : final === 'DITUNDA' ? 'Menunggu dokumen ahli waris' : 'Dibatalkan atas permintaan pemilik',
    });
  }
  return out;
}

async function seedAll(): Promise<void> {
  const owners: Owner[] = OWNER_NAMES.map((name, i) => ({
    id: `owner-${i + 1}`,
    name,
    type: name.startsWith('PT') || name.startsWith('CV') || name.startsWith('Koperasi') ? 'badan' : 'individu',
    nikMasked: `6401************${String(10 + (i % 80)).padStart(2, '0')}`,
    phone: `0812${String(10000000 + i * 137).slice(0, 8)}`,
  }));

  const parcels: Parcel[] = [];
  const history: StatusHistory[] = [];
  const documents: DocumentRec[] = [];
  const issues: Issue[] = [];
  const targets: Target[] = [];
  const versions: DatasetVersion[] = [];

  const docBlobs = new Map<string, Blob>();
  try {
    for (const type of DOC_TYPES) {
      const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
      pdf.setFontSize(16);
      pdf.text('MineGIS - Dokumen Contoh', 48, 64);
      pdf.setFontSize(11);
      pdf.text(`Jenis dokumen: ${type}`, 48, 92);
      pdf.setTextColor(100, 116, 139);
      pdf.text('Dokumen ini disertakan sebagai contoh untuk pratinjau aplikasi.', 48, 112);
      pdf.text('Data sebenarnya berasal dari unggahan pengguna.', 48, 128);
      docBlobs.set(type, pdf.output('blob'));
    }
  } catch { /* preview falls back to metadata */ }

  const { sites: penajamSites, refs: referenceLayers, kebun } = await loadPenajamData();
  const activeSites = penajamSites.length ? penajamSites : SITES;

  activeSites.forEach((site) => {
    if (!site.geometry) {
      const boundary = makeSiteBoundary(site.center[0], site.center[1], 0.012, 0.011, 14);
      site.geometry = boundary.geometry;
    }
  });

  const kebunBuilt = buildKebunParcels({
    sites: activeSites,
    features: kebun,
    owners,
    docBlobs,
    complete: true,
  });
  parcels.push(...kebunBuilt.parcels);
  history.push(...kebunBuilt.history);
  documents.push(...kebunBuilt.documents);
  issues.push(...kebunBuilt.issues);

  activeSites.forEach((site) => {
    const siteParcels = parcels.filter((p) => p.siteId === site.id);
    const totalArea = siteParcels.reduce((sum, p) => sum + p.areaSurvey, 0);
    const targetArea = Math.round(totalArea * 0.8);
    const targetCount = siteParcels.length ? Math.max(1, Math.round(siteParcels.length * 0.8)) : 0;
    targets.push({ id: `target-${site.id}-2026`, siteId: site.id, period: '2026', targetArea, targetCount });
    site.targetArea = targetArea;
    site.targetCount = targetCount;

    if (siteParcels.length) {
      const publishedAt = iso(now - DAY * 12);
      versions.push({
        id: `ds-${site.id}-v1`,
        siteId: site.id,
        versionNo: 1,
        status: 'published',
        sourceName: 'persil_kebun_penajam.zip',
        createdAt: publishedAt,
        createdBy: 'Data Steward',
        publishedAt,
        publishedBy: 'PMO Approver',
        stats: {
          new: siteParcels.length,
          geometry: 0,
          attribute: 0,
          missing: 0,
          conflict: 0,
          unchanged: 0,
        },
        note: 'Baseline SHP kebun Penajam',
      });
    }
  });

  const activeSiteIds = activeSites.map((s) => s.id);
  const users: AppUser[] = [
    { id: 'u1', name: 'Aditya Pratama', email: 'aditya@minegis.id', role: 'executive', siteIds: 'all', active: true, lastActiveAt: iso(now - DAY * 1) },
    { id: 'u2', name: 'Sari Wulandari', email: 'sari@minegis.id', role: 'pmo', siteIds: 'all', active: true, lastActiveAt: iso(now - DAY * 2) },
    { id: 'u3', name: 'Rizky Hidayat', email: 'rizky@minegis.id', role: 'steward', siteIds: 'all', active: true, lastActiveAt: iso(now - DAY * 4) },
    { id: 'u4', name: 'Bayu Saputra', email: 'bayu@minegis.id', role: 'surveyor', siteIds: activeSiteIds.slice(0, 2), active: true, lastActiveAt: iso(now - DAY * 9) },
    { id: 'u5', name: 'Nadia Putri', email: 'nadia@minegis.id', role: 'admin', siteIds: 'all', active: true, lastActiveAt: iso(now - DAY * 1) },
    { id: 'u6', name: 'Hendra Gunawan', email: 'hendra@minegis.id', role: 'executive', siteIds: activeSiteIds.slice(2, 3), active: false, lastActiveAt: iso(now - DAY * 40) },
  ];

  const firstVersion = versions[0];
  const firstDoc = documents[0];
  const firstParcel = parcels[0];
  const audit: AuditEntry[] = [
    ...(firstVersion ? [{ at: iso(now - DAY * 12), actor: 'Rizky Hidayat', role: 'steward' as const, action: 'dataset.publish', entity: 'datasetVersion', entityId: firstVersion.id, detail: 'Publish baseline SHP kebun Penajam' }] : []),
    ...(firstDoc ? [{ at: iso(now - DAY * 10), actor: 'Sari Wulandari', role: 'pmo' as const, action: 'document.approve', entity: 'document', entityId: firstDoc.id, detail: `Setujui dokumen ${firstDoc.type}` }] : []),
    ...(firstParcel ? [{ at: iso(now - DAY * 4), actor: 'Rizky Hidayat', role: 'steward' as const, action: 'parcel.import.shp', entity: 'parcel', entityId: firstParcel.id, detail: `Impor ${parcels.length} bidang kebun dari SHP Penajam` }] : []),
    { at: iso(now - DAY * 2), actor: 'Aditya Pratama', role: 'executive', action: 'report.export', entity: 'report', detail: 'Ekspor ringkasan progres mingguan' },
  ];

  await db.transaction(
    'rw',
    [db.sites, db.owners, db.parcels, db.statusHistory, db.documents, db.datasetVersions, db.targets, db.issues, db.users, db.audit, db.appState, db.settings, db.referenceLayers],
    async () => {
      await db.sites.bulkPut(activeSites);
      await db.owners.bulkPut(owners);
      await db.parcels.bulkPut(parcels);
      await db.statusHistory.bulkAdd(history);
      await db.documents.bulkPut(documents);
      await db.datasetVersions.bulkPut(versions);
      await db.targets.bulkPut(targets);
      await db.issues.bulkPut(issues);
      await db.users.bulkPut(users);
      await db.audit.bulkAdd(audit);
      await db.referenceLayers.bulkPut(referenceLayers);
      await db.settings.put({ key: 'app', value: DEFAULT_SETTINGS });
      await setState('seeded', true);
      await setState('seedVersion', 5);
    },
  );
}

let seedPromise: Promise<void> | null = null;

async function doEnsureSeed(): Promise<void> {
  const seeded = await db.appState.get('seeded');
  if (seeded?.value) return;
  const count = await db.parcels.count();
  if (count > 0) {
    await setState('seeded', true);
    return;
  }
  await seedAll();
}

export function ensureSeed(): Promise<void> {
  if (!seedPromise) seedPromise = doEnsureSeed();
  return seedPromise;
}

/** Add newly available EEST/RBI layers and real kebun parcels without wiping data. */
export async function ensurePenajamData(): Promise<void> {
  try {
    const { refs, kebun } = await loadPenajamData();
    if (refs.length) {
      await db.referenceLayers.delete('ref-penajam-agrikebun').catch(() => {});
      for (const ref of refs) {
        const existing = await db.referenceLayers.get(ref.id);
        if (!existing) await db.referenceLayers.put(ref);
        else if ((ref.id === 'ref-penajam-kebun' || ref.id === 'ref-penajam-ladang') && existing.name !== ref.name) {
          await db.referenceLayers.update(ref.id, { name: ref.name });
        }
      }
    }

    const hasKebun = (await db.parcels.where('id').startsWith('kebun-').count()) > 0;
    if (!hasKebun && kebun.length) {
      const sites = await db.sites.toArray();
      const owners = await db.owners.toArray();
      if (!owners.some((o) => o.id === UNKNOWN_OWNER.id)) {
        await db.owners.put(UNKNOWN_OWNER);
        owners.push(UNKNOWN_OWNER);
      }
      const built = buildKebunParcels({ sites, features: kebun, owners });
      if (built.parcels.length) {
        await db.parcels.bulkPut(built.parcels);
        await db.statusHistory.bulkAdd(built.history);
        await db.audit.add({
          at: new Date().toISOString(),
          actor: 'Data Steward',
          role: 'steward',
          action: 'parcel.import.eest',
          entity: 'parcel',
          detail: `${built.parcels.length} bidang kebun dari EEST/RBI 50K`,
        });
      }
    }

    const legacy = await db.parcels.filter((p) => (
      p.geomSource === 'Survey RTK-GNSS'
      || p.geomSource === 'Estimasi Voronoi (demo)'
      || p.geomSource === 'Estimasi Voronoi'
    )).toArray();
    if (legacy.length) {
      await db.parcels.bulkPut(legacy.map((p) => ({ ...p, geomSource: 'Geometri estimasi', accuracy: 25 })));
    }
  } catch { /* offline or data missing */ }
}

export async function reseed(): Promise<void> {
  try {
    localStorage.setItem('minegis.site', 'all');
    localStorage.setItem('minegis.village', '');
  } catch { /* ignore */ }
  await Promise.all([
    db.parcels.clear(), db.statusHistory.clear(), db.documents.clear(),
    db.datasetVersions.clear(), db.datasetChanges.clear(), db.targets.clear(),
    db.issues.clear(), db.audit.clear(), db.sites.clear(), db.owners.clear(),
    db.users.clear(), db.appState.clear(), db.parcelGeomHistory.clear(),
    db.referenceLayers.clear(), db.importIssues.clear(), db.settings.clear(),
  ]);
  seedPromise = null;
  await seedAll();
}
