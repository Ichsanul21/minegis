# UI Spec

## Kerangka

| Elemen | Ukuran/perilaku |
|---|---|
| Sidebar | 236 px; 68 px pada ≤1024 px (label disembunyikan); ≤820 px diganti bottom bar |
| Topbar | 62 px; site selector, pencarian global, ekspor, pemilih peran |
| Konten | padding 22–24 px; scroll vertikal |
| Map | tinggi `100vh - 106px`, minimum 460 px |
| Drawer persil | 380 px; 100% pada ≤820 px |
| Panel filter peta | 250 px; disembunyikan ≤820 px |
| Tabel | header sticky; scroll horizontal bila perlu |
| Modal | lebar 420 px, overlay `rgba(15,23,42,.42)` |

## Perilaku komponen

### Topbar
- Site selector: `Semua site` + daftar site; mengubah seluruh halaman.
- Pencarian: Enter → pindah ke Peta dan memfilter.
- Ekspor: dropdown (GeoJSON, Excel, SHP, PDF, backup, impor).
- Peran: select; langsung mengubah izin.
- Avatar: inisial nama aktor per peran.

### Dashboard
- Klik baris site → filter site.
- Klik item pengecualian → Peta dengan kata kunci.
- Semua angka mengikuti site + periode.
- Sumber data (versi SHP/tanggal) terlihat di header.
- Peta progres dimuat lazy (±450 ms); skeleton “Menyiapkan citra satelit…”. Klik persil/site/desa → popup; “Detail” → drawer; “Buka di Peta” → Peta + site + persil terpilih.
- Label desa hanya tampil setelah site dipilih; tidak ada polygon batas desa.
- Klik site → auto-zoom ke site (zoom 14); reset site → zoom fit semua.
- Panel pengecualian membuka **modal kualitas data** berisi pasangan tumpang tindih dan geometri tidak valid; setiap baris punya aksi ke Peta.

### Peta
- Segmented basemap; mode Google tanpa key menampilkan panduan.
- Toolbar: merge (jika ≥2 dipilih), split (jika persil terpilih), overlay overlap, tabel, layer referensi, cetak peta.
- Edit geometri: mode Sketch; bar “Selesai/Batal”; validasi sebelum simpan.
- Split: modal arah potong + rasio; induk diarsipkan, anak mewarisi status/dokumen.
- Merge: centang baris di tabel atribut, lalu “Gabungkan”.
- Layer referensi: unggah GeoJSON, toggle visibilitas, hapus.
- Cetak peta: screenshot ArcGIS (Esri/OSM).
- Filter status: multi-select; jumlah per status.
- Klik persil → drawer; klik X/backdrop → tutup.
- Tabel atribut toggle; maks 300 baris ditampilkan.
- Legenda mengikuti status yang ada, menampilkan **label lengkap + jumlah**.
- Atribusi di kanan bawah.
- Tombol segitiga mengaktifkan overlay tumpang tindih (merah); nonaktif di mode Google. Legenda menambahkan baris “Tumpang tindih”.
- Panel filter dapat ditutup (ikon chevron) → tombol “Filter (n)” dengan badge; legenda dapat dilipat menjadi pill.
- Preferensi buka/tutup disimpan di localStorage.
- Di mobile, panel filter menjadi bottom sheet dengan backdrop; default tertutup.
- Site di topbar → auto-zoom ke site.

### Drawer persil
- Tab Ringkasan: 3 luas + selisih, atribut, edit (izin), ubah status, checklist.
- Tab Riwayat: timeline transisi terbaru.
- Tab Dokumen: unggah versi, verifikasi, setujui, buka/unduh.
- Tombol edit/transisi disembunyikan tanpa izin.

### Update SHP
- Versi list: aktif/draft/arsip.
- Draft: ringkasan chip, terima/tolak semua, tabel perubahan.
- Publish: konfirmasi; diblokir bila konflik pending.
- Rollback: konfirmasi; hanya untuk versi terbit.
- Unggah: drag & drop atau pilih file; batas 10 GB/20.000 fitur; peringatan untuk file >512 MB.
- Pesan hasil (toast/alert) hilang otomatis.

### Dokumen
- Filter **Project** memakai state site global (sinkron dengan topbar); pilihan menampilkan jumlah persil.
- Filter **Kelengkapan**: Semua / Kurang dokumen / Lengkap; dihitung dari dokumen wajib yang belum terunggah.
- Pencarian teks berlaku di atas kedua filter.
- Daftar persil dengan indikator jumlah dokumen kurang.
- Checklist per tahap; item kurang beraksen amber.
- Pratinjau PDF/gambar; jika Blob tidak ada, tampilkan metadata.
- Aksi verifikasi/setujui sesuai izin dan status.

### Pengguna
- Admin: ubah peran, aktif/nonaktif, tambah pengguna.
- Non-admin: read-only.
- Matriks izin selalu terlihat.

### Pengaturan & notifikasi
- Bell di topbar: daftar peringatan (mandek, dokumen, overlap, geometri invalid, dataset stale), badge belum dibaca, tandai semua.
- Pengaturan: ambang mandek/overlap/umur dataset, gating dokumen, target prorata, backup/restore, reset data, estimasi penyimpanan.
- Navigasi halaman menutup panel notifikasi.

## State

| State | Tampilan |
|---|---|
| Loading awal | splash merek + “Menyiapkan data lokal…” |
| Loading peta | overlay tipis + teks |
| Data kosong | empty state dengan aksi |
| Error peta | kartu penjelasan + saran beralih mode |
| Error aplikasi | error boundary + tombol muat ulang |
| Sukses aksi | alert/toast singkat |

## Responsif

| Breakpoint | Perubahan |
|---|---|
| ≥1280 | 6 KPI sejajar; 3 kolom dokumen |
| 1024–1279 | 3 KPI/baris; sidebar ikon |
| 768–1023 | 2 KPI/baris; panel filter peta disembunyikan |
| <=820 | Sidebar diganti bottom bar: Dashboard, Peta, Update SHP, Dokumen, Lainnya |

## Format

- Tanggal: `27 Nov 2026`; waktu: `27 Nov 2026, 09.15`.
- Angka: `id-ID` (titik ribuan, koma desimal).
- Luas: `ha` (2 desimal) dengan nilai m² di detail.
- Uang: `Rp 1,45 M` / `Rp 950,0 jt` / `Rp 1.234.567` (detail).
- Persen: 1 desimal.

## Copy

- Bahasa Indonesia, ringkas, tanpa istilah teknis di UI.
- Hindari kata “simulasi”, “mock”, “dummy” di antarmuka.
- Tombol memakai kata kerja: “Unggah”, “Publish”, “Rollback”, “Verifikasi”.
- Error menjelaskan tindakan: “Pilih site terlebih dahulu.” bukan “Invalid siteId”.

## Aksesibilitas

- Semua tombol ikon punya `aria-label`/`title`.
- Fokus terlihat; urutan tab logis.
- Kontras AA.
- Status selalu punya label, bukan hanya warna.
- Tabel dapat digulir dengan keyboard.

## Kinerja

- Muat awal tanpa peta < 3 dtk.
- Peta dimuat hanya saat halaman Peta dibuka.
- Filter/pencarian di klien; tidak ada request jaringan.
- Hindari render ulang seluruh peta saat memilih satu persil (v1.0 masih membangun ulang graphics; optimasi berikutnya).
