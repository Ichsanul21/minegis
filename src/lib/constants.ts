import type { ParcelStatus, Role } from './types';

export interface StatusDef {
  key: ParcelStatus;
  label: string;
  short: string;
  color: string;
  soft: string;
  text: string;
  pattern: 'solid' | 'hatch' | 'dots' | 'cross' | 'sparse';
  stage: number;
}

export const STATUSES: StatusDef[] = [
  { key: 'IDENTIFIKASI', label: 'Identifikasi', short: 'Identifikasi', color: '#64748b', soft: '#f1f5f9', text: '#334155', pattern: 'dots', stage: 0 },
  { key: 'SOSIALISASI', label: 'Sosialisasi', short: 'Sosialisasi', color: '#475569', soft: '#f1f5f9', text: '#334155', pattern: 'dots', stage: 1 },
  { key: 'INVENTARISASI', label: 'Inventarisasi & Pengukuran', short: 'Inventarisasi', color: '#c2410c', soft: '#fff7ed', text: '#9a3412', pattern: 'hatch', stage: 2 },
  { key: 'PENILAIAN', label: 'Penilaian', short: 'Penilaian', color: '#b45309', soft: '#fffbeb', text: '#92400e', pattern: 'hatch', stage: 3 },
  { key: 'MUSYAWARAH', label: 'Musyawarah / Kesepakatan', short: 'Musyawarah', color: '#6d28d9', soft: '#f5f3ff', text: '#5b21b6', pattern: 'solid', stage: 4 },
  { key: 'PEMBAYARAN', label: 'Pembayaran', short: 'Pembayaran', color: '#1d4ed8', soft: '#eff6ff', text: '#1e40af', pattern: 'solid', stage: 5 },
  { key: 'PELEPASAN', label: 'Pelepasan Hak', short: 'Pelepasan Hak', color: '#0f766e', soft: '#f0fdfa', text: '#115e59', pattern: 'solid', stage: 6 },
  { key: 'SELESAI', label: 'Selesai', short: 'Selesai', color: '#15803d', soft: '#f0fdf4', text: '#166534', pattern: 'solid', stage: 7 },
  { key: 'BERMASALAH', label: 'Bermasalah / Sengketa', short: 'Sengketa', color: '#b91c1c', soft: '#fef2f2', text: '#991b1b', pattern: 'cross', stage: 4 },
  { key: 'DITUNDA', label: 'Ditunda', short: 'Ditunda', color: '#78716c', soft: '#fafaf9', text: '#57534e', pattern: 'sparse', stage: 4 },
  { key: 'DIBATALKAN', label: 'Dibatalkan', short: 'Dibatalkan', color: '#44403c', soft: '#f5f5f4', text: '#292524', pattern: 'cross', stage: 0 },
];

export const STATUS_MAP: Record<ParcelStatus, StatusDef> = Object.fromEntries(
  STATUSES.map((s) => [s.key, s]),
) as Record<ParcelStatus, StatusDef>;

export const STAGE_WEIGHTS: Record<string, number> = {
  IDENTIFIKASI: 5,
  SOSIALISASI: 10,
  INVENTARISASI: 25,
  PENILAIAN: 15,
  MUSYAWARAH: 20,
  PEMBAYARAN: 15,
  PELEPASAN: 10,
  SELESAI: 0,
};

export function progressForStatus(status: ParcelStatus): number {
  const def = STATUS_MAP[status];
  if (status === 'SELESAI' || status === 'PELEPASAN') return 100;
  if (status === 'BERMASALAH' || status === 'DITUNDA' || status === 'DIBATALKAN') return 40;
  const order = ['IDENTIFIKASI', 'SOSIALISASI', 'INVENTARISASI', 'PENILAIAN', 'MUSYAWARAH', 'PEMBAYARAN', 'PELEPASAN'];
  const idx = order.indexOf(status);
  const cum = [5, 15, 40, 55, 75, 90, 100];
  return idx >= 0 ? cum[idx] : def.stage * 10;
}

export const ROLE_DEFS: Record<Role, { label: string; short: string; desc: string }> = {
  executive: { label: 'Executive / Petinggi', short: 'Executive', desc: 'Monitoring & laporan, read-only' },
  pmo: { label: 'PMO / Approver', short: 'PMO', desc: 'Approve publish SHP & dokumen' },
  steward: { label: 'Data Steward', short: 'Steward', desc: 'Kelola SHP, dokumen, atribut' },
  surveyor: { label: 'Surveyor', short: 'Surveyor', desc: 'Usul perubahan geometri' },
  admin: { label: 'Administrator', short: 'Admin', desc: 'Konfigurasi & pengguna' },
};

export const DOC_TYPES = [
  'KTP/KK',
  'Sertifikat',
  'Peta Bidang',
  'Dokumen Penilaian',
  'Berita Acara Kesepakatan',
  'Bukti Pembayaran',
  'Akta Pelepasan',
];

export const DOC_RULES: Record<ParcelStatus, string[]> = {
  IDENTIFIKASI: [],
  SOSIALISASI: ['KTP/KK', 'Sertifikat'],
  INVENTARISASI: ['KTP/KK', 'Sertifikat', 'Peta Bidang'],
  PENILAIAN: ['KTP/KK', 'Sertifikat', 'Peta Bidang', 'Dokumen Penilaian'],
  MUSYAWARAH: ['KTP/KK', 'Sertifikat', 'Peta Bidang', 'Dokumen Penilaian', 'Berita Acara Kesepakatan'],
  PEMBAYARAN: ['KTP/KK', 'Sertifikat', 'Peta Bidang', 'Dokumen Penilaian', 'Berita Acara Kesepakatan', 'Bukti Pembayaran'],
  PELEPASAN: DOC_TYPES,
  SELESAI: DOC_TYPES,
  BERMASALAH: ['KTP/KK', 'Sertifikat'],
  DITUNDA: ['KTP/KK', 'Sertifikat'],
  DIBATALKAN: [],
};

export const RIGHT_TYPES = ['SHM', 'SHGB', 'HGU', 'Girik', 'Lainnya'];

export const BASEMAPS = [
  { id: 'schematic', label: 'Skematik' },
  { id: 'esri', label: 'Esri' },
  { id: 'osm', label: 'OSM' },
  { id: 'google', label: 'Google' },
] as const;

export type BasemapId = (typeof BASEMAPS)[number]['id'];
