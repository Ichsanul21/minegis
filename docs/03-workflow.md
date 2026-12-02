# 03 — Workflow Akuisisi

## Tahapan

| # | Status | Bobot progres | Dokumen wajib |
|---|---|---|---|
| 1 | IDENTIFIKASI | 5 | — |
| 2 | SOSIALISASI | 15 | KTP/KK, Sertifikat |
| 3 | INVENTARISASI | 40 | + Peta Bidang |
| 4 | PENILAIAN | 55 | + Dokumen Penilaian |
| 5 | MUSYAWARAH | 75 | + Berita Acara Kesepakatan |
| 6 | PEMBAYARAN | 90 | + Bukti Pembayaran |
| 7 | PELEPASAN | 100 | + Akta Pelepasan |
| 8 | SELESAI | 100 | semua |

Status cabang: **BERMASALAH** (sengketa), **DITUNDA**, **DIBATALKAN**. Progres untuk status cabang = 40 (kecuali dibatalkan tidak dihitung di metrik).

## Transisi yang diizinkan

| Dari | Ke | Catatan |
|---|---|---|
| IDENTIFIKASI | SOSIALISASI | maju satu tahap |
| SOSIALISASI | INVENTARISASI | |
| INVENTARISASI | PENILAIAN | |
| PENILAIAN | MUSYAWARAH | |
| MUSYAWARAH | PEMBAYARAN | |
| PEMBAYARAN | PELEPASAN | |
| PELEPASAN | SELESAI | |
| status aktif | BERMASALAH | wajib catatan; membuat isu sengketa |
| status aktif | DITUNDA | wajib catatan |
| sebelum PEMBAYARAN | DIBATALKAN | |
| BERMASALAH/DITUNDA | status sebelumnya | diselesaikan manual |

Implementasi: `nextStatuses()` + `transitionParcel()`. Setiap transisi menulis `statusHistory` dan `audit`. **Rollback satu tahap belum tersedia** (⚠️).

## Izin

| Aksi | Executive | PMO | Steward | Surveyor | Admin |
|---|---|---|---|---|---|
| Lihat dashboard/peta | ✅ | ✅ | ✅ | ✅ | ✅ |
| Ubah atribut persil | — | — | ✅ | ✅ | ✅ |
| Transisi status | — | — | ✅ | ✅ | ✅ |
| Unggah SHP | — | — | ✅ | ✅ | ✅ |
| Review diff | — | ✅ | — | — | ✅ |
| Publish/rollback | — | ✅ | — | — | ✅ |
| Unggah dokumen | — | — | ✅ | — | ✅ |
| Verifikasi dokumen | — | ✅ | ✅ | — | ✅ |
| Setujui dokumen | — | ✅ | — | — | ✅ |
| Kelola pengguna/reset | — | — | — | — | ✅ |

Izin diimplementasikan di `PERMISSIONS` (`src/lib/context.tsx`) dan hanya membatasi tampilan/aksi UI. Tidak ada penegakan server.

## Aturan penting

1. **Status, progres, nilai, dan dokumen adalah milik sistem** — import SHP tidak boleh mengubahnya.
2. Transisi menyimpan aktor, peran, waktu, dan catatan.
3. Sengketa membuat entri `issues` bertipe `DISPUTE`.
4. Checklist dokumen ditampilkan per tahap dan **memblokir transisi** ke tahap berikutnya bila dokumen wajib belum `verified`/`approved` (dapat dimatikan di Pengaturan). Admin dapat override dengan catatan; tercatat audit.
5. **Kelengkapan dokumen = file sudah diunggah**; verifikasi/persetujuan adalah status terpisah. Metrik mengecualikan persil `DIBATALKAN` dan `archived`.
6. Setiap edit/split/merge/restore geometri menulis `parcelGeomHistory` dan audit.

## Diagram

```
IDENTIFIKASI → SOSIALISASI → INVENTARISASI → PENILAIAN
      → MUSYAWARAH → PEMBAYARAN → PELEPASAN → SELESAI
           │             │
           ├── BERMASALAH ──→ (kembali)
           ├── DITUNDA ─────→ (kembali)
           └── DIBATALKAN
```
