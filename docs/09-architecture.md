# 09 — Arsitektur

## Bentuk

Single Page Application (Vite + React + TypeScript). Tidak ada server, API, atau database eksternal. Seluruh state persisten berada di IndexedDB.

```
┌──────────────────────────────────────────────┐
│ React SPA                                    │
│  features/ (dashboard, map, shp, docs, …)    │
│  components/ (layout, UI, chart)             │
│  lib/ (domain, db, seed, metrics, actions)   │
├──────────────────────────────────────────────┤
│ Dexie / IndexedDB  ·  Blob dokumen           │
│ localStorage (peran, site)                   │
├──────────────────────────────────────────────┤
│ ArcGIS SDK (Esri/OSM)  ·  Google Maps JS API │
│ shpjs · turf · xlsx · jsPDF · JSZip          │
└──────────────────────────────────────────────┘
```

## Folder

```
src/
  lib/
    types.ts        model domain
    constants.ts    status, bobot, dokumen, peran
    db.ts           skema Dexie + audit helper
    seed.ts         data contoh + reseed
    context.tsx     sesi/peran/izin/site/pencarian
    metrics.ts      rumus dashboard
    actions.ts      transisi, edit, dokumen
    datasets.ts     diff/publish/rollback SHP
    importers.ts    SHP/GeoJSON/Excel
    exporters.ts    GeoJSON/Excel/SHP/PDF/bundle
    geo.ts          area, bbox, normalisasi
    format.ts       format id-ID
  components/       Layout, ExportMenu, ui, charts
  features/
    dashboard/ map/ shp/ docs/ users/ audit/
  styles.css        token desain + komponen
```

## Aliran data

1. Halaman memakai `useLiveQuery` untuk membaca Dexie.
2. Aksi memanggil `actions.ts`/`datasets.ts` yang menulis Dexie dalam transaksi.
3. Query reaktif memperbarui UI.
4. Audit ditulis di setiap mutasi.

Tidak ada cache global tambahan; Dexie adalah sumber kebenaran.

## Backend-readiness

- Model di `types.ts` adalah bentuk DTO yang diusulkan.
- `datasets.ts` memisahkan aturan bisnis dari UI.
- `context.tsx` memisahkan izin dari komponen.
- Untuk backend: tambahkan `HttpRepository`, ganti pemanggilan `db`, pindahkan `PERMISSIONS` dan file storage ke server. Kontrak di `15-api-contract.md`.

## Build & deploy

```bash
npm run build      # tsc + vite build → dist/
npm run preview
```

Deploy `dist/` ke hosting statis (Nginx, S3+CloudFront, Vercel, Netlify). Tidak perlu Node runtime. SPA tanpa client routing, jadi tidak perlu fallback rewrite.

## Kinerja

- `@arcgis/core` di-split oleh Vite dan dimuat hanya saat mode Esri/OSM.
- Dashboard memount peta setelah ±450 ms (`DashboardMap`) agar KPI tampil lebih dulu.
- Google script dimuat sekali secara lazy.
- Chart digambar dengan SVG manual (tanpa library chart).
- Build utama ~1,96 MB (gzip ~602 KB) karena dependensi; engine peta berada di chunk terpisah. PWA meng-cache app shell (precache ±2,4 MB).

## Keputusan arsitektur

- [ADR-0001 Vite SPA](adr/0001-vite-spa.md)
- [ADR-0002 Dua engine basemap](adr/0002-two-engine-basemap.md)
- [ADR-0003 IndexedDB local-first](adr/0003-indexeddb-local-first.md)
