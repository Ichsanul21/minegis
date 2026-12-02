# 05 — GIS di Browser

## Penyimpanan & CRS

- Semua geometri disimpan sebagai GeoJSON **WGS84 (EPSG:4326)**.
- `shpjs` membaca `.prj` dan mereproyeksi ke WGS84 saat import (jika `.prj` tersedia).
- Tidak ada PostGIS; tidak ada validasi topologi tingkat database.

## Perhitungan luas

- `areaGeom` dihitung dengan `@turf/area` (geodesik, meter²).
- `areaSurvey` dan `areaDoc` berasal dari file/dokumen/manual.
- Dashboard memakai `areaSurvey` untuk realisasi; `areaGeom` untuk perbandingan.
- Selisih `areaDoc` vs `areaGeom` > 5% ditandai sebagai pengecualian.

> Jangan menghitung luas dari derajat secara manual. Selalu gunakan turf.

## Normalisasi geometri

`normalizeGeometry()` menerima:
- `Feature`, `Polygon`, `MultiPolygon`, `GeometryCollection`.
- Menolak titik/garis (tidak relevan untuk persil).
- GeometryCollection digabung menjadi MultiPolygon.

Batasan:
- Tidak memperbaiki self-intersection.
- Tidak mengecek geometri berada di dalam batas site.
- Tidak mengecek overlap antar-persil (hanya dilaporkan lewat selisih luas/isu).

## Akurasi & keterlacakan

Setiap persil menyimpan `geomSource` dan `accuracy` (meter). Seed memakai “Survey RTK-GNSS ±0,15 m”; import SHP memakai “Import SHP ±0,5 m”.

Hierarki praktik: RTK-GNSS > total station > drone > digitasi citra > sketsa sertifikat.

## Encoding & data legacy

- Shapefile lama sering memakai DBF non-UTF8. `shpjs` mengandalkan pembacaan DBF; jika nama pemilik rusak, konversi encoding di sumber sebelum unggah.
- NIB/kode wajib ada untuk matching. Tanpa kode, baris dilewati dengan peringatan.
- File `.shp` tunggal dapat diunggah, tetapi ZIP (.shp/.dbf/.shx/.prj) sangat disarankan.

## Split/merge, edit & versioning geometri

Sudah diterapkan:

- **Edit geometri**: ArcGIS Sketch (Esri/OSM); validasi self-intersection, luas minimum, batas site, overlap; simpan dengan alasan; tulis `parcelGeomHistory`.
- **Restore**: memilih snapshot geometri lama; divalidasi ulang sebelum diterapkan.
- **Split**: potong berdasarkan axis (vertikal/horizontal) dan rasio 20–80%; validasi anak di dalam induk, tidak saling overlap, total luas ≈ induk (1%); induk diarsipkan, anak mewarisi status/atribut/dokumen, nilai dibagi proporsional.
- **Merge**: pilih ≥2 persil; union harus satu polygon; primary dipilih; nilai/luas dijumlah; persil lain diarsipkan (`mergedInto`).
- **Riwayat**: `parcelGeomHistory` menyimpan geometri sebelum perubahan + aktor/alasan; audit terpisah.

## Deteksi kualitas geometri

- **Tumpang tindih** (`quality.detectOverlaps`): prefilter bbox per pasangan, lalu `turf.intersect`; area irisan dihitung dengan `turf.area`. Hanya pasangan dengan irisan > 1 m² yang dilaporkan. Hasil muncul di dashboard (modal kualitas) dan overlay merah di Peta.
- **Geometri tidak valid** (`quality.detectInvalidGeometries`): `turf.kinks` mendeteksi self-intersection; persil ditandai di modal kualitas.
- **Selisih luas** dokumen vs geometri > 5% tetap menjadi pengecualian terpisah.
- **Duplikat kode/NIB** dideteksi saat import SHP (`CONFLICT`).
- Deteksi berjalan di klien; kompleksitas O(n²) dengan prefilter bbox. Untuk dataset besar (>1.500 persil), pindahkan ke backend/spatial index.

## Data contoh

Seed memakai **Penajam Paser Utara** (Babulu, Waru, Penajam, Sepaku) dari layer RBI turunan `shp/PENAJAMPASERUTARA/` (GeoJSON di `public/data/penajam/`). Hanya **26 polygon kebun nyata** dari `persil_kebun_penajam.zip` yang menjadi persil. Geometri dan atribut sumber (`KODE`, `KECAMATAN`, `LUAS_M2`, `SUMBER`) tidak diubah; pemilik, desa, sertifikat, status, progres, dokumen, target, dan riwayat adalah data pelengkap. Tidak ada Voronoi, tumpang tindih, atau geometri invalid sintetis.

Sumber data:
- `shp/PENAJAMPASERUTARA/` — layer `ADMINISTRASIKECAMATAN`, `PEMUKIMAN`, `AGRIKEBUN`, `ADMINISTRASI_LN`, `SUNGAI`; diffilter/dipotong ke 4 kecamatan Penajam.
- `shp/PENAJAMPASERUTARA/persil_kebun_penajam.zip` — 26 bidang kebun untuk seed dan sampel import.
- `shp/7. Vegetasi ... Indonesia.zip` (3,3 GB) adalah layer vegetasi nasional; tidak dimuat ke aplikasi karena ukuran/performa, tetapi bisa dijadikan layer referensi/backend.
- Regenerasi: `npm run data:penajam` (membutuhkan folder `shp/PENAJAMPASERUTARA/`).

## Layer referensi

GeoJSON (batas desa, IUP, kawasan hutan) dapat diunggah dan disimpan lokal. Layer dirender di atas basemap pada mode Esri/OSM; tidak mengubah data persil.

## Kinerja

- Rendering: ArcGIS `GraphicsLayer`/Google `Data` untuk ratusan–ribuan persil.
- Di atas ~5.000 persil, gunakan generalisasi/klaster atau backend vector tile.
- Area & bbox dihitung di klien; tidak ada indeks spasial.
