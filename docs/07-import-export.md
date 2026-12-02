# 07 — Import / Export

## Import

### Format

| Format | Geometri | Atribut | Catatan |
|---|---|---|---|
| ZIP SHP | ✅ | ✅ (DBF) | `.shp/.dbf/.shx/.prj`; paling disarankan |
| `.shp` tunggal | ✅ | terbatas | peringatan; atribut/CRS bisa hilang |
| GeoJSON | ✅ | ✅ | Feature/FeatureCollection |
| Excel/CSV | ❌ | ✅ | update atribut by kode; persil baru butuh geometri |

Kolom yang dikenali (case-insensitive): `code/kode/nib`, `owner/pemilik`, `village/desa/kelurahan`, `district/kecamatan`, `cert_no/sertifikat`, `right_type/jenis_hak`, `area_doc/luas`, `value/nilai`.

### Pipeline

```
Pilih file
  → parse (shpjs / xlsx)
  → normalisasi geometri & hitung area (turf)
  → cocokkan kode dengan persil site
  → klasifikasi diff
  → draft versi + datasetChanges
  → review keputusan per baris
  → publish (transaksi) atau batal
```

Batas yang diterapkan: upload hingga **10 GB**, tetapi **parse di browser dibatasi 200 MB** dan **20.000 fitur** per import. `shpjs` menahan seluruh file di memori; file >200 MB berisiko out-of-memory. File besar harus diproses melalui pipeline offline (`npm run data:penajam` atau konversi GeoJSON di Node) atau backend/streaming.

### Klasifikasi diff

| Tipe | Arti | Default |
|---|---|---|
| `NEW` | Kode belum ada, geometri tersedia | accept |
| `GEOMETRY` | Geometri berubah | accept |
| `ATTRIBUTE` | Owner/desa/kecamatan/sertifikat/jenis hak/luas dokumen berubah | accept |
| `MISSING` | Ada di DB, tidak ada di file | accept → `archived = true` |
| `CONFLICT` | Kode ganda di file, atau baris tanpa geometri untuk persil baru | **pending** (wajib diputuskan) |
| `UNCHANGED` | Identik | reject (tidak ditampilkan sebagai perubahan) |

### Aturan publish

1. Transaksi Dexie: semua perubahan diterapkan atau tidak sama sekali.
2. `NEW` membuat persil status `IDENTIFIKASI`, progres 5, nilai 0.
3. `GEOMETRY` memperbarui geometri, `areaGeom`, `areaSurvey`; **status/progres/nilai tidak diubah**.
4. `ATTRIBUTE` hanya field sumber; **nilai (value) tidak diubah** oleh SHP.
5. `MISSING` mengarsipkan; tidak menghapus.
6. Versi published lama menjadi `archived`; versi baru `published`.
7. Audit mencatat aktor, versi, jumlah perubahan.

### Rollback

Membalik perubahan `accept` pada versi terbit:
- `NEW` → hapus persil yang dibuat,
- `GEOMETRY`/`ATTRIBUTE` → pulihkan `oldData`,
- `MISSING` → `archived = false`,
- versi menjadi `archived`; versi terbit sebelumnya dipulihkan.

## Export

| Format | Isi | Implementasi |
|---|---|---|
| GeoJSON | FeatureCollection persil terfilter | `exportGeoJSON` |
| Excel | atribut (kode, pemilik, 3 luas, status, nilai) | `exportExcel` |
| Shapefile ZIP | geometri + atribut | `buildShpZip` (writer internal `shp-write`, satu record per persil, MultiPolygon didukung) |
| PDF | ringkasan KPI, per site, pengecualian | `jsPDF` |
| Project bundle | seluruh tabel + file dokumen | `JSZip` |

Ekspor mengikuti **site & filter** yang aktif di aplikasi (kecuali PDF yang merangkum site terpilih).

## Batasan

- Import berjalan di main thread; file besar dapat membuat UI tersendat. Untuk produksi, pindahkan ke Web Worker.
- Tidak ada antrean job/persistensi job import (berbeda dari rencana backend).
- SHP export memakai writer internal `shp-write`; string non-ASCII dinormalisasi karena DBF lama menulis satu byte per karakter.
- Tidak ada validasi topologi/overlap otomatis.
