# 15 — Kontrak API (untuk backend fase berikutnya)

Dokumen ini **belum diimplementasikan**. Tujuannya agar backend dapat dibangun tanpa mengubah UI. Bentuk data mengikuti `src/lib/types.ts`.

## Konvensi

- Base: `/api/v1`.
- Auth: `Authorization: Bearer <access_token>` (JWT/OIDC).
- Envelope: `{ "data": ..., "meta": ..., "errors": [...] }`.
- Pagination: `?page=1&per_page=50` (maks 200) → `meta.total`.
- Mutasi SHP/dokumen: header `Idempotency-Key`.
- Konflik versi: `If-Match` dengan `updated_at`/`version`.
- Waktu: ISO 8601 UTC.
- Error: `{ code, field?, message }`.

Kode error: `VALIDATION_ERROR` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `DUPLICATE_CODE` (409), `VERSION_CONFLICT` (409), `PAYLOAD_TOO_LARGE` (413), `GEOMETRY_INVALID` (422), `CRS_UNSUPPORTED` (422), `RATE_LIMITED` (429), `INTERNAL` (500).

## Auth & pengguna

| Method | Path | Keterangan |
|---|---|---|
| POST | `/auth/login` | email/password → access + refresh |
| POST | `/auth/refresh` | rotasi token |
| GET | `/me` | profil + peran + site |
| GET | `/users` | admin |
| POST | `/users` | admin |
| PATCH | `/users/:id` | peran, status, site |
| GET | `/roles` | daftar peran + izin |

## Site & persil

| Method | Path | Keterangan |
|---|---|---|
| GET | `/sites` | daftar site yang boleh diakses |
| GET | `/parcels` | filter `site`, `status`, `q`, `bbox`, `page` |
| GET | `/parcels/:id` | detail + geometri |
| PATCH | `/parcels/:id` | atribut (bukan status/geometri) |
| PATCH | `/parcels/:id/geometry` | `{ geometry, reason }` + validasi |
| GET | `/parcels/:id/geometry-history` | riwayat geometri |
| POST | `/parcels/:id/geometry/restore` | `{ history_id, reason }` |
| POST | `/parcels/:id/transition` | `{ to, note, override? }` |
| GET | `/parcels/:id/history` | riwayat status |
| POST | `/parcels/:id/split` | `{ geometry parts[] }` (fase lanjutan) |
| POST | `/parcels/:id/merge` | `{ parcel_ids[] }` (fase lanjutan) |

Contoh `PATCH /parcels/:id`:

```json
{ "owner_name": "Andi Mappatoba", "village": "Sorowako", "area_doc": 1200 }
```

## Dokumen

| Method | Path | Keterangan |
|---|---|---|
| GET | `/parcels/:id/documents` | metadata + versi |
| POST | `/parcels/:id/documents` | multipart `type`, `file`, `note` |
| POST | `/documents/:id/verify` | peran PMO/steward |
| POST | `/documents/:id/approve` | peran PMO |
| GET | `/documents/:id/download` | signed URL / stream |
| GET | `/parcels/:id/completeness` | checklist + persentase |

## Dataset SHP

| Method | Path | Keterangan |
|---|---|---|
| GET | `/sites/:siteId/datasets` | daftar versi |
| POST | `/datasets` | unggah SHP/GeoJSON/Excel (multipart) → draft + diff |
| GET | `/datasets/:id/changes` | baris diff |
| PATCH | `/datasets/:id/changes/:changeId` | `{ decision: "accept"|"reject" }` |
| POST | `/datasets/:id/publish` | transaksi; tolak jika konflik pending |
| POST | `/datasets/:id/rollback` | balik perubahan |
| GET | `/datasets/:id/download` | sumber/GeoJSON |

Aturan server sama dengan `07-import-export.md`: SHP tidak boleh mengubah `status`, `progress`, `value`, dokumen.

## Dashboard

| Method | Path | Keterangan |
|---|---|---|
| GET | `/dashboard/summary?site=&period=` | KPI, S-curve, by-site, pengecualian |
| GET | `/dashboard/status?site=` | distribusi status |
| GET | `/dashboard/exceptions?site=` | mandek, dokumen, selisih, sengketa |

Rumus wajib identik dengan `metrics.ts`.

## Audit & ekspor

| Method | Path | Keterangan |
|---|---|---|
| GET | `/audit` | filter aktor/aksi/entitas/tanggal |
| POST | `/exports` | `{ format, filters }` → job |
| GET | `/exports/:id` | status + URL unduhan |

## Webhook (opsional)

| Event | Kapan |
|---|---|
| `parcel.status_changed` | transisi status |
| `dataset.published` | publish SHP |
| `document.approved` | dokumen disetujui |
| `import.failed` | import gagal |

HMAC-SHA256 pada header `X-Signature`, retry eksponensial.

## Catatan implementasi

- Semua endpoint memfilter per site sesuai penugasan pengguna.
- Otorisasi dicek di server, bukan hanya UI.
- Audit ditulis dalam transaksi yang sama dengan mutasi.
- File disimpan di object storage; DB hanya metadata.
- Untuk data besar: `GET /parcels?bbox=` dengan limit + vector tile terpisah.
