# MineGIS — Monitoring Land Acquisition

WebGIS untuk memantau progres pembebasan lahan: peta persil, dashboard capaian, pembaruan dataset SHP berversi, dan pengelolaan dokumen. Aplikasi ini **frontend-only / local-first** — seluruh data tersimpan di browser (IndexedDB) dan tidak memerlukan server.

## Menjalankan

```bash
npm install
cp .env.example .env.local   # opsional, isi API key basemap
npm run dev
```

Buka `http://localhost:5173`.

```bash
npm run build      # typecheck + build produksi
npm run test       # unit test (Vitest)
npm run preview    # cek hasil build
npm run smoke      # smoke test UI (butuh dev server berjalan)
npm run smoke:shp  # alur import SHP → publish
npm run data:penajam # regenerasi GeoJSON Penajam dari shp/PENAJAMPASERUTARA/
```

## Fitur

- **Dashboard eksekutif** — target vs realisasi, kurva S, sebaran status, progres per site, **peta satelit ringkas** (klik persil/site/desa → popup), pengecualian (mandek, dokumen kurang, selisih luas, **tumpang tindih**, geometri tidak valid, sengketa), aktivitas terbaru.
- **Peta 3 mode** — Skematik (SVG fallback), Esri World Imagery, OpenStreetMap, dan Google (read-only) dengan filter status yang bisa diminimize, legenda berlabel lengkap, **overlay tumpang tindih**, layer referensi GeoJSON, cetak peta, tabel atribut, dan panel detail persil.
- **Geometri** — edit/digitasi (Esri/OSM), validasi overlap/batas site/self-intersection, riwayat geometri + restore, split (axis/rasio), merge (union).
- **Update SHP berversi** — unggah ZIP SHP, paket `.shp` + `.dbf` + `.prj` + `.cpg` sekaligus, GeoJSON, atau Excel; diff otomatis (baru/geometri/atribut/hilang/konflik), **pratinjau peta sebelum/sesudah**, deteksi overlap saat draft, keputusan per baris, publish atomik, rollback.
- **Dokumen** — checklist wajib per tahap, unggah versi baru, verifikasi, persetujuan, pratinjau PDF/gambar, filter project/kelengkapan, **gating transisi status**.
- **Peran & audit** — pergantian peran (Executive, PMO, Steward, Surveyor, Admin), matriks izin, riwayat aktivitas lokal.
- **Kualitas data** — tumpang tindih, geometri invalid, di luar site, sliver, duplikat, selisih luas, skor kualitas.
- **Notifikasi & pengaturan** — pusat notifikasi lokal, ambang batas, penegakan dokumen, target prorata.
- **Ekspor** — GeoJSON, Shapefile (ZIP), Excel multi-sheet, laporan PDF per site/desa, backup project (ZIP) dan impor kembali.
- **PWA** — app shell dapat di-install/offline; basemap tetap butuh koneksi.

## Data contoh

Saat pertama dibuka, aplikasi memuat **4 kecamatan di Penajam Paser Utara** (Babulu, Waru, Penajam, Sepaku) dari data RBI turunan `shp/PENAJAMPASERUTARA/` (GeoJSON di `public/data/penajam/`). **26 bidang kebun** dari SHP `shp/PENAJAMPASERUTARA/persil_kebun_penajam.zip` menjadi satu-satunya persil; geometri dan atribut sumber tidak diubah. Pemilik, desa, sertifikat, status, progres, dokumen, target, dan riwayat adalah data pelengkap. Sampel import bersih tersedia di `public/samples/persil_waru.zip`; pilih site **Waru** sebelum mengimpor. Sampel dengan perubahan (1 baru, 1 geometri, 2 atribut, 5 tetap) tersedia di `public/samples/persil_waru_berubah.zip`. Sampel sumber lengkap 26 bidang tetap ada di `public/samples/persil_kebun_penajam.zip`. Gunakan **Reset data contoh** di sidebar untuk mengembalikan kondisi awal.

## Batasan penting

- Data tersimpan **per browser/perangkat**; tidak ada sinkronisasi antar pengguna.
- Peran adalah pengaturan tampilan, **bukan autentikasi/otorisasi aman**; gating dokumen dapat dilewati lewat DevTools.
- Menghapus data browser menghapus data aplikasi — lakukan **Backup project** rutin.
- Mode Google memerlukan API key dan koneksi; mode Esri/OSM tetap dapat dipakai tanpa key (dengan batasan).
- Split memakai potongan axis/rasio; edit bebas tersedia lewat edit geometri di Esri/OSM.
- PWA hanya meng-cache app shell; basemap tidak tersedia offline.
- Skala nyaman: ribuan persil. Untuk data jauh lebih besar, diperlukan backend/tile server.

Detail lengkap: [`docs/00-index.md`](docs/00-index.md).

## Struktur singkat

```
src/
  lib/          domain, Dexie, seed, import/export, metrik, aksi
  components/   layout, UI primitives, chart
  features/     dashboard, map, shp, docs, users, audit
  styles.css    design tokens + komponen
docs/           spesifikasi teknis, desain, ADR
scripts/        smoke test Playwright
```

## Environment

```
VITE_ARCGIS_API_KEY=        # opsional; tanpa key memakai tile World Imagery publik
VITE_GOOGLE_MAPS_API_KEY=   # wajib untuk mode Google
```

API key terlihat di browser. Batasi per HTTP referrer/domain dan pasang quota. Jangan commit `.env.local`.
