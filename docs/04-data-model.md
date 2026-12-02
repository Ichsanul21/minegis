# 04 — Model Data (Dexie)

Database: **IndexedDB** via Dexie, nama `minegis`, versi skema saat ini **1**.

## Tabel

| Tabel | Key | Indeks | Isi |
|---|---|---|---|
| `sites` | `id` | `code`, `name` | Site/blok, center, target |
| `owners` | `id` | `name`, `type` | Pemilik (individu/badan) |
| `parcels` | `id` | `siteId`, `code`, `status`, `ownerId`, `updatedAt` | Persil + geometri |
| `statusHistory` | `++id` | `parcelId`, `at`, `to` | Riwayat transisi |
| `documents` | `id` | `parcelId`, `type`, `status`, `uploadedAt` | Metadata + Blob |
| `datasetVersions` | `id` | `siteId`, `versionNo`, `status`, `publishedAt` | Versi SHP |
| `datasetChanges` | `++id` | `versionId`, `parcelId`, `changeType`, `decision` | Baris diff |
| `targets` | `id` | `siteId`, `period` | Target tahunan |
| `issues` | `id` | `parcelId`, `type`, `status` | Sengketa/selisih |
| `audit` | `++id` | `at`, `action`, `entity`, `entityId` | Log aktivitas |
| `users` | `id` | `role`, `email` | Pengguna (lokal) |
| `appState` | `key` | — | Flag seed, preferensi |
| `parcelGeomHistory` | `++id` | `parcelId`, `at`, `changeType` | Riwayat geometri (edit/split/merge/restore) |
| `referenceLayers` | `id` | `kind`, `visible` | GeoJSON batas desa/IUP |
| `importIssues` | `++id` | `versionId`, `severity` | Temuan validasi import |
| `settings` | `key` | — | Ambang batas & aturan |

> Boolean **tidak boleh** dijadikan indeks IndexedDB. `archived` sengaja tidak diindeks.

## Entitas inti

```
sites 1─N parcels 1─N statusHistory
              │  └─1─N documents
              └─N─1 owners

sites 1─N datasetVersions 1─N datasetChanges
sites 1─N targets
parcels 1─N issues
users 1─N audit
```

### `parcels`

| Field | Tipe | Catatan |
|---|---|---|
| `id` | string | prefix `kebun-<KODE>` untuk seed SHP |
| `siteId`, `code` | string | `code` = NIB/kode bidang |
| `certNo`, `rightType` | string | SHM/SHGB/HGU/Girik/Lainnya |
| `ownerId`, `ownerName` | string | nama didenormalisasi untuk tampilan |
| `village`, `district` | string | |
| `areaDoc` | number | m² dari dokumen |
| `areaSurvey` | number | m² hasil ukur |
| `areaGeom` | number | m² dari geometri (turf) |
| `status` | enum | lihat `03-workflow.md` |
| `progress` | number | 0–100 |
| `value` | number | IDR |
| `geometry` | GeoJSON | Polygon/MultiPolygon, WGS84 |
| `geomSource`, `accuracy` | string/number | keterlacakan kualitas |
| `archived` | boolean? | tidak dihapus saat hilang dari SHP |
| `createdAt`, `updatedAt` | ISO string | |

### `datasetChanges`

Menyimpan `oldData` dan `newData` untuk rollback. Tipe: `NEW`, `GEOMETRY`, `ATTRIBUTE`, `MISSING`, `CONFLICT`, `UNCHANGED`. Keputusan: `accept`, `reject`, `pending`.

## Migrasi

Skema saat ini **versi 2** (menambah `parcelGeomHistory`, `referenceLayers`, `importIssues`, `settings`). Setiap perubahan skema **wajib**:

```ts
this.version(2).stores({
  parcels: 'id, siteId, code, status, ownerId, updatedAt, baru',
}).upgrade(async (tx) => {
  // isi/transformasi data
});
```

Jangan menghapus definisi versi lama. Dexie akan menjalankan upgrade berurutan.

## Seed

- `ensureSeed()` hanya mengisi jika `appState.seeded` belum ada dan `parcels` kosong.
- Dijaga `seedPromise` agar StrictMode/double-mount tidak menggandakan.
- Data seed: 4 kecamatan di Penajam Paser Utara (Babulu, Waru, Penajam, Sepaku) dari GeoJSON RBI turunan `shp/PENAJAMPASERUTARA/`; **26 polygon kebun nyata** dari `persil_kebun_penajam.zip` menjadi satu-satunya persil. Atribut sumber dan geometri tidak diubah; pemilik, desa, sertifikat, status, progres, dokumen, target, dan riwayat adalah pelengkap. Tidak ada Voronoi atau isu geometri sintetis.
- `reseed()` dipakai tombol **Reset data contoh**.

## Penyimpanan dokumen

- File disimpan sebagai `Blob` di `documents.blob`; metadata di field lain.
- Pratinjau memakai `URL.createObjectURL` dan direvoke setelah dipakai.
- Kuota IndexedDB bergantung browser (umumnya ratusan MB–GB). Untuk dokumen besar, gunakan OPFS (belum diterapkan).

## Backup

`exportProjectBundle()` menulis `data.json` + `documents/<id>.bin` ke ZIP. `importProjectBundle()` mengosongkan tabel lalu memuat ulang. Ini pengganti sinkronisasi backend pada v1.0.
