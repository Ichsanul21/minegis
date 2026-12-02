# 02 — Kebutuhan

Legenda: ✅ berfungsi penuh · ⚠️ terbatas/simulasi · ❌ belum ada (butuh backend).

## Functional requirements

### Dashboard

| ID | Kebutuhan | Status | Implementasi |
|---|---|---|---|
| FR-DSH-01 | KPI target, realisasi, capaian, variance, persil selesai, persil mandek | ✅ | `metrics.ts`, `DashboardPage` |
| FR-DSH-02 | Kurva S rencana vs realisasi | ✅ | `SCurve` (SVG) |
| FR-DSH-03 | Sebaran status (donut + angka) | ✅ | `Donut` |
| FR-DSH-04 | Progres per site + drill-down | ✅ | tabel per site, klik → filter site |
| FR-DSH-05 | Panel pengecualian + aging persil mandek | ✅ | `metrics.stalled`, `docMissing`, `areaMismatch`, `disputes` |
| FR-DSH-06 | Data freshness (versi SHP, tanggal, kelengkapan dokumen) | ✅ | `metrics.freshness` |
| FR-DSH-07 | Ekspor ringkasan PDF/Excel | ✅ | `exportPDF`, `exportExcel` |
| FR-DSH-08 | Notifikasi/email terjadwal | ❌ | butuh backend |
| FR-DSH-09 | Peta progres satelit di dashboard | ✅ | `DashboardMap` (ArcGIS compact, lazy) |
| FR-DSH-10 | Klik persil/site/desa → popup ringkasan | ✅ | popup di `DashboardMap`; desa = label agregat |
| FR-DSH-11 | Popup → drawer detail / buka peta | ✅ | `ParcelDrawer`, `focusParcelId` |
| FR-DSH-12 | Modal kualitas data (tumpang tindih & geometri invalid) | ✅ | `DashboardPage` |
| FR-DSH-13 | Filter desa + target prorata | ✅ | `computeMetrics({ village })` |
| FR-DSH-14 | Skor kualitas data | ✅ | `metrics.dataQualityScore` |
| FR-DSH-15 | Pusat notifikasi lokal | ✅ | `NotificationBell` |
| FR-DSH-16 | Pengaturan ambang batas & gating | ✅ | `SettingsPage` |

### Peta

| ID | Kebutuhan | Status | Implementasi |
|---|---|---|---|
| FR-MAP-01 | Layer persil dengan warna status + legenda | ✅ | `ArcGisMap`, `GoogleMap`, `SchematicMap` |
| FR-MAP-02 | Basemap Skematik/Esri/OSM/Google | ✅ | `BASEMAPS`, engine terpisah |
| FR-MAP-03 | Filter status + pencarian | ✅ | `MapPage` |
| FR-MAP-04 | Popup/detail persil + drawer | ✅ | `ParcelDrawer` |
| FR-MAP-05 | Tabel atribut | ✅ | panel bawah |
| FR-MAP-06 | Zoom/pan | ✅ | ArcGIS/Google; skematik zoom sederhana |
| FR-MAP-07 | Ukur jarak/luas, digitasi polygon | ❌ | fase lanjutan |
| FR-MAP-08 | Vector tile server | ❌ | butuh backend |
| FR-MAP-09 | Panel filter & legenda dapat diminimize | ✅ | `MapPage` + localStorage |
| FR-MAP-10 | Auto-zoom ke site terpilih | ✅ | `focusSiteId` di `ArcGisMap` |
| FR-MAP-11 | Label desa (agregat, tanpa batas) | ✅ | hanya saat site dipilih |
| FR-MAP-12 | Overlay tumpang tindih | ✅ | toggle di `MapPage`; Skematik/Esri/OSM |
| FR-MAP-13 | Legenda label lengkap + jumlah | ✅ | dashboard & Peta |
| FR-MAP-14 | Cetak peta (screenshot) | ✅ | ArcGIS `takeScreenshot` |
| FR-MAP-15 | Layer referensi GeoJSON | ✅ | panel layer |
| FR-MAP-16 | Edit/split/merge dari peta | ✅ | toolbar + drawer |

### Data persil

| ID | Kebutuhan | Status | Implementasi |
|---|---|---|---|
| FR-PCL-01 | Melihat & mengubah atribut persil | ⚠️ | edit lokal; tanpa otorisasi server |
| FR-PCL-02 | Tiga luas: surat, ukur, geometri + selisih | ✅ | `Parcel.areaDoc/areaSurvey/areaGeom` |
| FR-PCL-03 | Deteksi selisih luas > 5% | ✅ | metrik + pengecualian |
| FR-PCL-04 | Split/merge persil | ❌ | fase lanjutan |
| FR-PCL-05 | Riwayat status | ✅ | `statusHistory` |
| FR-PCL-06 | Riwayat geometri | ❌ | disimpan per versi dataset |
| FR-PCL-07 | Lampiran dokumen | ✅ | `documents` (Blob) |
| FR-PCL-08 | Arsipkan persil (tidak hapus) | ✅ | `archived` |
| FR-PCL-09 | Deteksi tumpang tindih antar-persil | ✅ | `quality.detectOverlaps` (bbox + turf intersect) |
| FR-PCL-10 | Deteksi geometri tidak valid (self-intersection) | ✅ | `quality.detectInvalidGeometries` (turf kinks) |
| FR-PCL-11 | Edit/digitasi geometri + validasi | ✅ | ArcGIS Sketch; `updateParcelGeometry` |
| FR-PCL-12 | Riwayat geometri + restore | ✅ | `parcelGeomHistory`, `restoreParcelGeometry` |
| FR-PCL-13 | Split persil (axis/rasio) | ✅ | `splitParcel`, `validateSplit` |
| FR-PCL-14 | Merge persil (union) | ✅ | `mergeParcels`, `validateMerge` |
| FR-PCL-15 | Layer referensi GeoJSON | ✅ | `ReferenceLayersPanel`, `referenceLayers` |

### Workflow

| ID | Kebutuhan | Status | Implementasi |
|---|---|---|---|
| FR-WF-01 | Transisi status per tahap | ✅ | `actions.transitionParcel` |
| FR-WF-02 | Peran per transisi | ⚠️ | izin UI (`parcel.edit`) |
| FR-WF-03 | Alasan pada transisi khusus | ✅ | catatan transisi |
| FR-WF-04 | Approval berlapis/SLA | ❌ | butuh backend |
| FR-WF-05 | Dokumen wajib memblokir transisi | ✅ | `settings.enforceDocs` |
| FR-WF-06 | Override dokumen oleh Admin | ✅ | tercatat audit |

### Update SHP

| ID | Kebutuhan | Status | Implementasi |
|---|---|---|---|
| FR-SHP-01 | Import ZIP SHP/GeoJSON | ✅ | `shpjs`, `parseImportFile` |
| FR-SHP-02 | Import atribut Excel/CSV | ✅ | `xlsx`; tanpa geometri |
| FR-SHP-03 | Diff baru/geometri/atribut/hilang/konflik | ✅ | `createDraftFromImport` |
| FR-SHP-04 | Keputusan terima/tolak per baris | ✅ | `setDecision`, `setAllDecisions` |
| FR-SHP-05 | Publish atomik | ✅ | Dexie transaction |
| FR-SHP-06 | Rollback versi | ✅ | `rollbackVersion` |
| FR-SHP-07 | SHP tidak menimpa status/progres/nilai | ✅ | aturan publish |
| FR-SHP-08 | Peta before/after | ❌ | tabel diff + ringkasan |
| FR-SHP-09 | Jadwal import otomatis | ❌ | butuh backend |

### Dokumen

| ID | Kebutuhan | Status | Implementasi |
|---|---|---|---|
| FR-DOC-01 | Checklist wajib per tahap | ✅ | `DOC_RULES` |
| FR-DOC-02 | Unggah versi baru | ✅ | `uploadDocument` |
| FR-DOC-03 | Verifikasi & persetujuan | ⚠️ | izin UI, bukan server |
| FR-DOC-04 | Pratinjau PDF/gambar | ✅ | Blob URL |
| FR-DOC-05 | Kelengkapan per persil/site | ✅ | metrik |
| FR-DOC-06 | Watermark/DRM dokumen | ❌ | fase lanjutan |
| FR-DOC-07 | Filter per project/site | ✅ | select project (state global) |
| FR-DOC-08 | Filter kelengkapan (kurang/lengkap) | ✅ | `DocsPage` |

### Pengguna, audit, ekspor

| ID | Kebutuhan | Status | Implementasi |
|---|---|---|---|
| FR-USR-01 | Daftar & tambah pengguna | ⚠️ | lokal |
| FR-USR-02 | Ganti peran | ⚠️ | `localStorage` |
| FR-USR-03 | Matriks izin | ✅ | `PERMISSIONS` |
| FR-AUD-01 | Audit perubahan | ⚠️ | log lokal, dapat dihapus user |
| FR-EXP-01 | Ekspor GeoJSON/Excel/SHP/PDF | ✅ | `exporters.ts` |
| FR-EXP-02 | Backup/restore project | ✅ | ZIP + Blob dokumen |
| FR-EXP-03 | Integrasi ERP/BPN | ❌ | butuh backend |
| FR-EXP-04 | Excel multi-sheet + PDF per desa | ✅ | `exportExcel`, `exportPDF` |

## Non-functional requirements

| Aspek | Target v1.0 | Status |
|---|---|---|
| Performa muat awal | < 3 dtk (tanpa basemap) | ✅ |
| Skala data | ribuan persil | ✅ |
| Build | `tsc` strict + Vite | ✅ |
| Aksesibilitas | kontras AA, fokus terlihat, status tidak hanya warna | ⚠️ sebagian |
| Responsif | desktop, tablet, mobile dasar | ✅ |
| Bahasa | Indonesia, format `id-ID` | ✅ |
| Offline | shell aplikasi dapat dibuka; basemap butuh koneksi | ⚠️ |
| Keamanan | key dibatasi domain, tanpa data sensitif produksi | ⚠️ |
| Multi-user | tidak ada | ❌ |
| Backup | manual via ZIP | ✅ |
| PWA | app shell installable/offline; basemap online | ✅ |
| Unit test | Vitest untuk geo/quality/metrics | ✅ |
| CI | typecheck + test + build | ✅ |

## Traceability ringkas

| FR | Uji |
|---|---|
| FR-DSH-01 | bandingkan KPI dengan query `parcels` |
| FR-SHP-03/04/05 | unggah GeoJSON contoh → diff → publish → cek status tidak berubah |
| FR-SHP-06 | rollback → geometri/atribut kembali |
| FR-DOC-02/03 | unggah → verifikasi → setujui |
| FR-EXP-02 | backup → reset → restore |
| FR-USR-02 | ganti peran → data tetap ada |
| FR-DSH-09/10 | peta dashboard tampil; klik persil/site/desa → popup |
| FR-DSH-11 | popup → drawer / peta dengan site + persil terpilih |
| FR-MAP-09 | minimize/buka filter; state bertahan setelah reload |
| FR-DOC-07/08 | filter project + kelengkapan mengubah daftar persil |
| FR-PCL-11/12 | edit geometri → validasi → riwayat → restore |
| FR-PCL-13/14 | split/merge menghasilkan bidang sesuai aturan |
| FR-WF-05 | transisi tanpa dokumen terverifikasi ditolak; override admin |
| FR-MAP-14/15 | cetak peta & layer referensi |
| FR-DSH-13/15/16 | filter desa/prorata, notifikasi, pengaturan |
| FR-PCL-09/10 | modal kualitas menampilkan pasangan tumpang tindih & geometri invalid |
| FR-MAP-12 | toggle overlay menampilkan polygon tumpang tindih |
