# User Flows

## 1. Monitoring mingguan (Executive)

```
Buka aplikasi
 → Dashboard (site: Semua)
 → baca KPI + ringkasan + kurva S
 → lihat panel pengecualian
 → klik site yang tertinggal → dashboard terfilter
 → buka Peta → filter status / cari persil
 → buka drawer persil → cek riwayat & dokumen
 → Ekspor → Laporan PDF
```

Tujuan: < 5 menit untuk mengetahui capaian, penyimpangan, dan 3 persil yang perlu perhatian.

## 2. Pembaruan SHP

```
Steward: Update SHP → pilih site → unggah ZIP SHP
 → sistem parse, normalisasi, diff
 → draft vN tampil dengan ringkasan + tabel perubahan
 → putuskan terima/tolak per baris (konflik wajib)
 → ajukan/publish (PMO/Admin)
 → versi baru aktif; audit tercatat
```

Jika salah:
```
PMO: buka versi aktif → Rollback
 → perubahan dibalik; versi sebelumnya aktif
```

Aturan: status, progres, nilai, dokumen tidak berubah oleh SHP.

## 3. Pembaruan dokumen

```
Steward: Dokumen → cari persil → pilih jenis dokumen → unggah
 → versi baru (vN) status "Diunggah"
 → PMO/Steward: Verifikasi → "Terverifikasi"
 → PMO: Setujui → "Disetujui"
 → checklist & kelengkapan dashboard diperbarui
```

Jika dokumen kurang: checklist menampilkan item “kurang”; dashboard menandai persil.

## 4. Ganti peran

```
Topbar → pilih peran
 → UI menyesuaikan izin (tombol hilang/nonaktif)
 → data TIDAK berubah, tidak ada reload/seed
 → audit transisi berikutnya memakai peran baru
```

## 5. Backup & pindah perangkat

```
Ekspor → Backup project (.zip)
 → salin file ke perangkat lain
 → buka aplikasi → Ekspor → Impor backup project
 → konfirmasi (data lokal diganti) → data + dokumen pulih
```

## 6. Reset demo

```
Sidebar → Reset data contoh → konfirmasi
 → seluruh data lokal dihapus → seed dijalankan ulang
```

## 7. Menangani konflik SHP

```
Draft → baris CONFLICT (kuning, pending)
 → buka detail kode, putuskan terima/tolak
 → semua konflik diputuskan → tombol Publish aktif
```

Jika tetap ada konflik: publish ditolak dengan pesan jelas.
