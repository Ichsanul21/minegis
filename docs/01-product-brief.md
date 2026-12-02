# 01 — Product Brief

## Latar belakang

Petinggi perlu memantau progres pembebasan lahan tanpa menunggu rekap manual. Data spasial (SHP) dan dokumen diperbarui berkala oleh tim lapangan/steward, tetapi belum ada satu layar yang menyatukan **capaian, pengecualian, versi data, dan kelengkapan dokumen**.

## Tujuan

1. Memberi satu sumber kebenaran untuk progres akuisisi per site/desa/persil.
2. Menampilkan capaian terhadap target dan penyimpangan (variance) secara cepat.
3. Mengelola pembaruan SHP sebagai **versi** yang dapat direview, dipublish, dan di-rollback tanpa merusak data progres.
4. Menjaga kelengkapan dan versi dokumen per tahap.
5. Menjadi produk frontend yang dapat diserahkan dan dipakai tanpa backend, serta siap disambungkan ke backend.

## Aktor

| Aktor | Kebutuhan utama |
|---|---|
| **Executive / Petinggi** | Ringkasan capaian, tren, pengecualian, laporan; read-only. |
| **PMO / Approver** | Menyetujui publish SHP dan dokumen. |
| **Data Steward** | Mengunggah SHP, memperbarui atribut, mengelola dokumen. |
| **Surveyor** | Mengusulkan perubahan geometri/atribut. |
| **Administrator** | Pengguna, peran, reset data, audit. |

## Lingkup v1.0 (frontend)

- Dashboard eksekutif + drill-down site.
- Peta persil 3 mode basemap + filter + detail.
- Update SHP: import, diff, keputusan, publish, rollback.
- Dokumen: checklist, unggah versi, verifikasi, persetujuan, pratinjau.
- Peran (tampilan), audit lokal, ekspor, backup/restore.

## Non-goals v1.0

- Autentikasi aman, multi-user, sinkronisasi real-time.
- Integrasi ERP/keuangan/BPN.
- Pengesahan kadastral; sistem hanya menampung hasil.
- Skala 100k+ persil tanpa tile server.
- Aplikasi mobile lapangan dengan GPS/offline penuh.

## Metrik keberhasilan

| Metrik | Target |
|---|---|
| Waktu menemukan status persil | < 10 detik (cari + buka detail) |
| Waktu menyiapkan laporan progres | < 1 menit (ekspor PDF) |
| Pembaruan SHP tanpa mengubah progres | 100% (aturan publish) |
| Kelengkapan dokumen terlihat per tahap | 100% persil punya checklist |
| Data dapat dipindahkan | Backup/restore ZIP berhasil |

## Batasan yang disepakati

Ini **produk frontend single-user**. Data tidak tersinkron antar perangkat; peran bukan keamanan; data dapat hilang jika cache browser dibersihkan. Backend adalah fase berikutnya (lihat `12-roadmap.md`).
