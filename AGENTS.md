# AGENTS.md

Petunjuk kerja untuk agen di repo ini. Baca sebelum mengubah kode.

## Ringkas produk

WebGIS monitoring land acquisition, **frontend-only / local-first**. Data persil, dokumen, versi SHP, riwayat geometri, layer referensi, dan audit tersimpan di browser (Dexie/IndexedDB). Backend menyusul; UI harus tetap berfungsi tanpa server.

## Perintah

```bash
npm install            # sekali
npm run dev            # Vite dev server
npm run build          # tsc + vite build (wajib lulus sebelum selesai)
npm run typecheck      # tsc --noEmit
npm test               # Vitest (unit test lib)
npm run preview        # cek hasil build
npm run brand:assets   # trim logo Alenkosa + generate ikon PWA
npm run proposal       # screenshot fitur + PDF proposal
npm run smoke          # Playwright: dashboard, peta, kualitas, dokumen, mobile
npm run smoke:shp      # Playwright: import SHP → diff → publish → audit
```

Verifikasi minimum: `npm run typecheck` + `npm test` + `npm run build` + smoke. Screenshot smoke tersimpan di `.smoke/` (di-ignore).

## Peta file

- `src/lib/types.ts` — model domain.
- `src/lib/db.ts` — skema Dexie. **Perubahan skema wajib naikkan `db.version(n)` + `.upgrade()`**; jangan hapus versi lama.
- `src/lib/seed.ts` — data contoh; seed hanya saat DB kosong (dijaga `seedPromise`). Memuat `public/data/penajam/*.geojson` (RBI) dan 26 bidang kebun dari SHP Penajam; atribut/geometri sumber tidak diubah, sisanya pelengkap.
- `src/lib/datasets.ts` — pipeline SHP: draft → diff → keputusan → publish → rollback.
- `src/lib/importers.ts` — parsing SHP/GeoJSON/Excel di browser (`shpjs`, `xlsx`).
- `src/lib/exporters.ts` — GeoJSON/Excel/SHP/PDF/project bundle.
- `src/lib/metrics.ts` — semua rumus dashboard (termasuk target prorata desa dan skor kualitas). Ubah rumus di sini, bukan di komponen.
- `src/lib/quality.ts` — deteksi tumpang tindih, geometri invalid, validasi edit/split/merge.
- `src/lib/actions.ts` — transisi (gating dokumen), edit/restore geometri, split/merge, dokumen, audit.
- `src/lib/context.tsx` — peran, izin, site/desa aktif, fokus persil, pencarian.
- `src/features/*` — halaman; `src/components/*` — UI & chart. `features/dashboard/DashboardMap.tsx` = peta ringkas dashboard (popup + drawer); `features/settings/SettingsPage.tsx`, `components/NotificationBell.tsx`, `features/map/ReferenceLayersPanel.tsx`.
- `public/brand/` — logo Alenkosa (hitam/putih) + ikon PWA. Branding produk di sidebar/splash; tidak ada overlay watermark.
- `proposal/` — deck proposal HTML+PDF, screenshot fitur, aset brand.
- `docs/` — spesifikasi & desain. `docs/design/` untuk token/wireframe.

## Aturan domain yang tidak boleh dilanggar

1. **SHP tidak boleh menimpa `status`, `progress`, `value`, atau dokumen.** Hanya geometri/atribut sumber (owner, desa, sertifikat, luas dokumen).
2. **Ganti peran tidak boleh menyentuh data.** Peran disimpan di `localStorage` (`minegis.role`), bukan tabel data.
3. **Publish dataset harus atomik** dan versi lama diarsipkan agar bisa `rollback`.
4. Persil **tidak dihapus** saat hilang dari file SHP — set `archived = true`.
5. **Area dihitung dari geometri** (`@turf/area`, meter²), bukan dari derajat.
6. Seed hanya jika `db.parcels.count() === 0`; jangan reseed saat role/mount berubah.
7. Deteksi kualitas data memakai `metrics.overlaps` dan `metrics.invalidGeometry`; jangan duplikasi logika di komponen.
8. Seed memakai **Penajam Paser Utara** (Babulu, Waru, Penajam, Sepaku) dari GeoJSON turunan RBI (`public/data/penajam/`). Hanya **26 polygon kebun nyata** dari layer EEST/RBI (`persil_kebun_penajam.zip`) yang menjadi persil. Atribut sumber (`KODE`, `KECAMATAN`, `LUAS_M2`, `SUMBER`) dan geometri tidak diubah; pemilik, desa, sertifikat, status, progres, dokumen, target, dan riwayat adalah pelengkap. Tidak ada Voronoi, tumpang tindih, atau geometri invalid sintetis. SHP-nya ada di `shp/PENAJAMPASERUTARA/persil_kebun_penajam.zip`; sampel unduhan di `public/samples/`.
9. Dokumen wajib harus **verified/approved** sebelum transisi (bisa diatur di Pengaturan); Admin boleh override dengan catatan.
10. Setiap perubahan geometri (edit/split/merge/restore) wajib menulis `parcelGeomHistory` + audit.
11. Split memakai potongan axis/rasio (bukan garis bebas); merge memakai union dan hanya menerima satu polygon.
12. Layer referensi hanya GeoJSON, disimpan di `referenceLayers`, dirender di mode Esri/OSM.

## Basemap

- Mode: `schematic` (SVG fallback), `esri`/`osm` (ArcGIS SDK), `google` (Google Maps JS API).
- Hanya **satu engine aktif**; `ArcGisMap` dan `GoogleMap` di-lazy-load dan di-destroy saat unmount.
- Dashboard memakai `ArcGisMap` compact (Esri) yang dimount setelah ±450 ms; jangan ubah menjadi import statis `@arcgis/core`.
- `ArcGisMap` menggambar outline site (convex hull) dan label desa (agregat centroid). Label desa hanya muncul saat site dipilih; **tidak ada polygon batas desa**.
- `focusSiteId` memicu auto-zoom ke site (zoom 14); tanpa itu, peta fit ke bbox semua persil (zoom 12).
- Peta punya tombol minimize filter/legenda; state disimpan di `localStorage` (`minegis.mapFiltersOpen`, `minegis.mapLegendOpen`); di mobile panel menjadi bottom sheet.
- Legenda menampilkan label status lengkap + jumlah, di dashboard dan halaman Peta.
- Overlay tumpang tindih di Peta memakai tombol segitiga; hanya tersedia untuk Skematik/Esri/OSM (bukan Google).
- Jangan pernah memakai URL tile Google langsung di luar Google Maps JS API (melanggar ToS).
- Esri tanpa API key memakai tile World Imagery publik; dengan key memakai `arcgis-imagery` (2 jt tile/bulan gratis).
- Google butuh `VITE_GOOGLE_MAPS_API_KEY` dan billing aktif (10 rb map load/bulan gratis). Tanpa key, tampilkan panduan — jangan crash.
- OSM memakai `tile.openstreetmap.org`; untuk produksi ganti ke provider/self-host (kebijakan pemakaian OSMF).

## Env

Salin `.env.example` → `.env.local`:

```
VITE_ARCGIS_API_KEY=
VITE_GOOGLE_MAPS_API_KEY=
```

Key memang terlihat di browser. Batasi per HTTP referrer/domain + quota. Jangan commit `.env.local`.

## Gotcha

- `@arcgis/core` besar; impor dinamis di dalam `useEffect` (jangan top-level) dan impor CSS-nya.
- `@arcgis/core` 5.x: `WebTileLayer` memakai placeholder `{level}/{row}/{col}`.
- Google Maps script hanya boleh dimuat sekali; gunakan `googlePromise` di `GoogleMap.tsx`.
- Dexie tidak boleh mengindeks boolean (`archived` sengaja tidak diindeks).
- Dokumen disimpan sebagai `Blob` di IndexedDB; seed menyertakan PDF contoh kecil (satu per jenis) agar pratinjau bekerja.
- Filter dokumen memakai `siteId` global (tersinkron dengan topbar); filter kelengkapan bersifat lokal.
- Hapus data browser = data hilang. Gunakan **Backup project** (ZIP) untuk memindahkan data.
- Build `tsc` strict; jangan biarkan `any` baru tanpa alasan.
- `detectOverlaps` memakai prefilter bbox lalu `turf.intersect`; O(n²) per pasangan. Untuk >1.500 persil, pertimbangkan grid/spatial index atau backend.
- Dexie schema v2 menambah `parcelGeomHistory`, `referenceLayers`, `importIssues`, `settings`; jangan menurunkan versi atau menghapus tabel.
- PWA (`vite-plugin-pwa`) hanya meng-cache app shell; basemap dan data besar tetap butuh jaringan/IndexedDB.
- Unit test ada di `src/**/*.test.ts` (Vitest); CI ada di `.github/workflows/ci.yml`.

## Definisi selesai

`npm run build` lulus, semua tombol yang tampil berfungsi lokal, tidak ada label "simulasi" di UI (dokumentasi boleh jujur), dan alur dashboard → peta → update SHP → dokumen tetap jalan tanpa backend.
