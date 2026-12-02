# Wireframes

## 1. Dashboard

```
┌──────────────────────────────────────────────────────────────────────┐
│ Progres Akuisisi    Site [Semua ▾]  Periode [2026 ▾]      ⤓ Ekspor  │
│ SHP v7 · 15 Nov · dokumen 84% · 105 persil · update 12 hari lalu     │
├─────────┬─────────┬─────────┬─────────┬─────────┬───────────────────┤
│ Target  │Realisasi│ Capaian │ Variance│ Selesai │ Mandek            │
│ 282 ha  │ 206 ha  │ 73,0%   │ -76 ha  │ 51/105  │ 11                │
│ —       │ +20 ha  │ +x pp   │ ▁▂▃▅▆   │ 49%     │ 53 dok kurang     │
├─────────┴─────────┴─────────┴─────────┴─────────┴───────────────────┤
│ Ringkasan: capaian 73%, tertinggal 76 ha; 11 mandek, 4 sengketa      │
├──────────────────────────────────────────────────────────────────────┤
│ Peta progres (Esri)              [Semua site]        [Buka peta]     │
│  - persil warna status · outline & label site · label desa          │
│  - klik persil/site/desa → popup ringkasan                           │
├───────────────────────────────────┬─────────────────────────────────┤
│ Kurva S (rencana vs realisasi)    │ Sebaran status (donut+legend)   │
├───────────────────────────────────┼─────────────────────────────────┤
│ Progres per site (tabel)          │ Pengecualian + aging            │
├───────────────────────────────────┼─────────────────────────────────┤
│ Kelengkapan dokumen (ring)        │ Aktivitas terbaru               │
└───────────────────────────────────┴─────────────────────────────────┘
```

## 2. Peta

```
┌──────────────┬──────────────────────────────────────────┬───────────┐
│ Filter status│ [Skematik|Esri|OSM|Google]      [▦]      │ DETAIL    │
│ ☐ Selesai 28 │                                          │ NIB …     │
│ ☐ Bayar   16 │              PETA                        │ Pemilik   │
│ ☐ …          │        (persil berwarna status)          │ 3 luas    │
│              │                                          │ Status    │
│ Ringkasan    │                                          │ Progres   │
│ Luas 431 ha  │                                          │ [Riwayat] │
│ Selesai 51   │                                          │ [Dokumen] │
├──────────────┴──────────────────────────────────────────┴───────────┤
│ Legenda (kiri bawah)          Tabel atribut (toggle)  © Esri/OSM     │
└──────────────────────────────────────────────────────────────────────┘
```

Mobile: panel filter disembunyikan; drawer menjadi full-screen.

Saat filter ditutup:

```
┌──────────────────────────────────────────────────────────────┐
│ [▸ Filter (2)]                            [Skematik|Esri|…] │
│                        PETA                                  │
│ [▸ Legenda]                                                  │
└──────────────────────────────────────────────────────────────┘
```

## 3. Update SHP

```
┌──────────────────────────────────────────────────────────────────────┐
│ Update SHP                 [Site ▾]              [Template Excel]    │
├───────────────────────┬──────────────────────────────────────────────┤
│ Versi dataset         │ v4 — Versi aktif                  [Rollback] │
│ v4 Aktif  28 Okt      │ SHP_…zip · 28 Okt · Data Steward             │
│ (draft)               │ [Baru 10][Geometri 7][Atribut 5][Hilang 2]   │
│                       │ [Konflik 4][Tetap 8]                         │
│                       │ Aturan: SHP tidak menimpa status/progres     │
│                       │ (draft) tabel perubahan + keputusan          │
├───────────────────────┴──────────────────────────────────────────────┤
│ Unggah versi baru                                                     │
│ ┌──────────────────────────────────────────────────────────────────┐ │
│ │            Tarik file ke sini atau pilih file                    │ │
│ │            ZIP SHP · GeoJSON · Excel/CSV                         │ │
│ └──────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────┘
```

## 4. Dokumen

```
┌───────────────┬──────────────────────────────┬───────────────────────┐
│               │ Dokumen Persil               │                       │
│               │ Project [Semua ▾]  Kelengkapan [Semua ▾]             │
├───────────────┼──────────────────────────────┼───────────────────────┤
│ Cari persil   │ 64.01.0101.0001  [Selesai]    │ Pratinjau             │
│ ▸ …0001  -1   │ Pemilik · Desa · Kecamatan   │ ┌───────────────────┐ │
│ ▸ …0002  ✓    │ Kelengkapan 85,71%           │ │ PDF / gambar      │ │
│ ▸ …0003  -2   │ ▓▓▓▓▓▓▓▓░░                   │ └───────────────────┘ │
│               │ Checklist tahap (6/7)        │ Sertifikat v1         │
│               │ ☑ KTP  ☑ Sertifikat …        │ [Verifikasi][Setujui] │
│               │ Unggah dokumen [Jenis ▾]     │ [Unduh]               │
│               │ Dokumen tersimpan (6)        │                       │
└───────────────┴──────────────────────────────┴───────────────────────┘
```

Tablet: kolom pratinjau pindah ke bawah. Mobile: satu kolom.

## 5. Pengguna & Peran

```
┌──────────────────────────────────────────────────────────────────────┐
│ Pengguna & Peran                             [+ Tambah pengguna]      │
│ Nama | Email | Peran ▾ | Akses site | Status | Terakhir aktif        │
├──────────────────────────────────────────────────────────────────────┤
│ Matriks izin per peran (baris kemampuan × kolom peran)               │
└──────────────────────────────────────────────────────────────────────┘
```

## 6. Navigasi

Desktop: sidebar 236 px (ikon + label) + topbar 62 px.
≤1024 px: sidebar 68 px (ikon saja).
≤820 px: konten satu kolom; filter peta disembunyikan; drawer penuh.
