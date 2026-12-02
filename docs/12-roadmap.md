# 12 — Roadmap

## v1.0 — Frontend product (selesai)

- Dashboard eksekutif, kurva S, peta progres, pengecualian.
- Peta 4 mode + fallback skematik, filter/legenda minimize.
- Update SHP berversi (diff/preview/publish/rollback).
- Dokumen berversi + checklist + gating transisi.
- Edit geometri, riwayat + restore, split/merge.
- Deteksi tumpang tindih, geometri invalid, luar site, sliver, duplikat.
- Peran (UI), audit lokal, notifikasi lokal, pengaturan.
- Layer referensi GeoJSON, cetak peta.
- Ekspor GeoJSON/Excel multi-sheet/SHP/PDF per desa + backup project.
- PWA app shell, unit test, smoke test, CI.

## v1.1 — Penyempurnaan frontend

| Item | Status |
|---|---|
| Web Worker parsing SHP/Excel | ⏳ |
| Virtualisasi tabel untuk >1.000 baris | ⏳ |
| Pencarian global dengan saran + riwayat | ⏳ |
| Audit aksesibilitas menyeluruh (axe) | ⏳ |
| Template laporan PDF lebih kaya (peta tersemat) | ⏳ |
| Clustering persil pada zoom rendah | ⏳ |

## v2.0 — Backend (setelah deal)

| Fase | Isi | Estimasi |
|---|---|---|
| Backend inti | PostgreSQL/PostGIS, auth, RBAC server, API kontrak | 4–5 minggu |
| Migrasi data | import bundle/seed, validasi, audit server | 1–2 minggu |
| Kolaborasi | multi-user, sinkronisasi, notifikasi email | 2–3 minggu |
| Berkas | object storage, signed URL, watermark | 1–2 minggu |
| Integrasi | ERP/keuangan, BPN (opsional) | sesuai kebutuhan |
| Hardening | uji beban, keamanan, UAT | 2–3 minggu |

**Total backend ±10–15 minggu** (tim 1 BE, 1 FE, 0,5 QA) — tergantung integrasi.

## Prinsip fase berikutnya

1. UI tidak ditulis ulang; ganti implementasi repository.
2. Pindahkan aturan `PERMISSIONS` ke server.
3. Audit menjadi append-only di server.
4. Data lokal menjadi cache/offline, bukan sumber kebenaran.
5. Kontrak API mengikuti `15-api-contract.md`.

## Milestone

- **M1** — demo frontend (sekarang).
- **M2** — deal & penentuan backend/hosting.
- **M3** — auth + data terpusat.
- **M4** — multi-user + dokumen server.
- **M5** — integrasi & go-live.
