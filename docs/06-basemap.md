# 06 — Basemap & Lisensi

## Prinsip

- Basemap adalah **kanvas**, bukan sumber data persil. Data persil tetap milik klien (SHP/GeoJSON/Excel).
- Hanya **satu engine peta aktif** pada satu waktu; engine dimuat lazy dan dihancurkan saat berpindah mode.
- Semua atribusi wajib tampil.

## Mode

| Mode | Engine | Sumber | Tanpa API key |
|---|---|---|---|
| **Skematik** | SVG internal | geometri persil | selalu tersedia |
| **Esri** | ArcGIS Maps SDK 5.x | World Imagery | memakai tile publik `services.arcgisonline.com` |
| **OSM** | ArcGIS Maps SDK | `tile.openstreetmap.org` | tersedia (kebijakan pemakaian) |
| **Google** | Google Maps JS API | citra Google (hybrid) | tidak tersedia; tampil panduan |

## Kuota gratis (per Nov 2026)

| Provider | Free tier | Batas penting |
|---|---|---|
| Esri (ArcGIS Location Platform) | **2.000.000 basemap tile/bulan** | lalu $0,15/1.000 tile |
| Google Maps JS API (Dynamic Maps) | **10.000 map load/bulan** | lalu $7/1.000 load |
| Google Map Tiles API 2D | 100.000 tile/bulan | **maks 15.000 tile/hari**, billing wajib |
| OSM | gratis | kebijakan tile OSMF; produksi disarankan self-host/provider |

Estimasi 20 pengguna × 2 sesi/hari × 22 hari = 880 sesi/bulan → jauh di bawah kuota Google maupun Esri.

## API key

```
VITE_ARCGIS_API_KEY=
VITE_GOOGLE_MAPS_API_KEY=
```

- Key terlihat di browser (memang begitu desainnya). **Wajib** batasi HTTP referrer/domain.
- Google: billing harus aktif; pasang quota harian untuk mencegah tagihan tak terduga.
- Esri: biarkan pay-as-you-go **OFF** jika hanya ingin free tier.
- Jangan commit `.env.local`.

## Perilaku tanpa key

- **Esri**: `ArcGisMap` memakai `TileLayer` World Imagery publik (`services.arcgisonline.com`, atribusi Esri/Maxar). Cukup untuk demo; untuk produksi gunakan API key resmi.
- **Google**: halaman mode Google menampilkan instruksi konfigurasi; tidak crash. Pengguna dapat beralih ke Esri/OSM/Skematik.
- **OSM**: berfungsi, tetapi `tile.openstreetmap.org` bukan untuk beban produksi.

## Aturan yang tidak boleh dilanggar

1. **Jangan** memakai URL tile Google (`mt*.google.com/vt`) di ArcGIS/Leaflet/MapLibre. Itu melanggar ToS.
2. Jangan cache/offline-kan tile Google.
3. Jangan menghapus atribusi Esri/OSM/Google.
4. Jangan memakai citra Google Earth untuk membuat layer produk.

## Arsitektur

```
BasemapPicker
├── ArcGisMap  (mode esri | osm)  → @arcgis/core dimuat dinamis
└── GoogleMap  (mode google)      → script Google dimuat sekali (googlePromise)
```

Saat berganti mode, `MapPage` meng-unmount engine lama; extent tidak disinkronkan antar-engine (mode baru memakai extent awal dari bbox data).

## Dashboard

Dashboard menampilkan **peta progres** memakai mode **Esri** dalam ukuran ringkas:

- `DashboardMap` memount `ArcGisMap` (compact) setelah ±450 ms agar KPI tampil lebih dulu.
- Outline site (convex hull) dan label site digambar; label desa (agregat centroid) muncul saat site dipilih.
- Klik persil/site/desa menampilkan popup React (bukan popup ArcGIS).
- Kontrol zoom tetap tersedia; atribusi tetap tampil.

## Layer referensi & cetak

- Unggah **GeoJSON** (batas desa, IUP, kawasan hutan) dari panel Layer referensi; layer disimpan lokal dan dapat di-toggle/hapus.
- Layer hanya dirender pada mode Esri/OSM.
- Tombol **Cetak peta** mengambil screenshot ArcGIS (`takeScreenshot`) dan mengunduh PNG; tidak tersedia di Skematik/Google.

## Rekomendasi produksi

- Esri World Imagery untuk citra utama.
- OSM/self-host (TileServer GL) untuk jalan.
- Sentinel-2 sebagai fallback citra gratis bila area tidak tercakup.
- Google hanya jika klien menerima batasan ToS dan kuota.
