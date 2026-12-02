# 11 — Testing & UAT

## Verifikasi otomatis

```bash
npm run typecheck
npm test
npm run build
npx vite --host 127.0.0.1 --port 5173   # terminal 1
npm run smoke                            # dashboard, peta, kualitas, dokumen, mobile
npm run smoke:shp                        # unggah → diff → publish → audit
```

`scripts/smoke.mjs` (Playwright) membuka aplikasi, memastikan dashboard tampil, memverifikasi seed memuat ≥20 persil kebun EEST + layer “Kebun (EEST)”, berpindah ke Peta/Update SHP/Dokumen/Pengguna, menyimpan screenshot ke `.smoke/`, dan gagal jika ada `pageerror`. `scripts/smoke-shp.mjs` menguji pipeline SHP dengan data site yang diekstrak dari IndexedDB.

## Skenario UAT

### Dashboard

1. Buka dashboard → KPI target/realisasi/capaian tampil.
2. Peta progres (Esri) muncul setelah beberapa detik; legenda status tampil.
3. Klik persil → popup ringkasan (kode, pemilik, status, luas, progres).
4. Klik “Detail” → drawer persil terbuka; tutup drawer.
5. Klik “Buka di Peta” → halaman Peta, site otomatis, persil terpilih, drawer terbuka.
6. Klik label site → popup site; “Filter dashboard” mengubah KPI/daftar; chip site bisa direset.
7. Setelah site dipilih, label desa muncul; klik desa → popup desa.
8. Ganti site → angka dan tabel per site berubah.
9. Hover Kurva S → tooltip menampilkan bulan, rencana, realisasi, dan selisih; hover Donut → tooltip status/jumlah; klik segmen Donut atau baris legenda → Peta terfilter status tersebut.
10. Klik “Tanpa progres” / “Dokumen wajib kurang” / “Selisih luas” / “Sengketa” → Peta terbuka dengan filter “Filter aktif: …” dan jumlah persil > 0.
11. Buka panel pengecualian → jumlah tanpa progres/dokumen/selisih/sengketa sesuai.
12. Ekspor PDF → file terunduh, isi sesuai site.
13. Ganti peran ke Executive → tombol edit/upload/publish tidak tersedia.

### Peta

1. Mode Esri memuat citra; tanpa key tetap memuat tile publik.
2. Mode OSM menampilkan jalan + atribusi.
3. Mode Google tanpa key menampilkan panduan; dengan key menampilkan citra.
4. Filter status mengurangi jumlah persil dan legenda.
5. Klik persil → drawer menampilkan atribut, riwayat, dokumen.
6. Klik ikon minimize pada panel filter → panel tertutup, tombol “Filter (n)” muncul; klik untuk membuka kembali.
7. Tutup legenda → muncul pill “Legenda”; klik untuk membuka.
8. Muat ulang halaman → status buka/tutup filter & legenda bertahan.
9. Di layar sempit, tombol Filter membuka bottom sheet dan dapat ditutup lewat backdrop.
10. Pilih site di topbar → peta auto-zoom ke site.
11. Cari kode kebun (mis. `64.01.1.K001`) → hanya persil kebun EEST yang tampil; drawer menampilkan “Sumber geometri: EEST/RBI 50K (tutupan lahan)”.
12. Filter “Sumber geometri” → EEST/RBI 50K atau Estimasi memfilter peta; tombol reset mengembalikan semua.
13. Cari kata kunci → peta auto-fit ke hasil; jika 0 hasil, muncul empty state dengan tombol reset.

### Kualitas data

1. Dashboard → klik “Tumpang tindih” pada panel pengecualian → modal menampilkan pasangan kode, luas irisan, dan persentase.
2. Klik “Peta” pada salah satu pasangan → peta membuka persil terkait.
3. Modal juga menampilkan daftar “Geometri tidak valid”.
4. Aktifkan tombol segitiga “Tumpang tindih” di Peta → polygon irisan tampil merah dan legenda menampilkan jumlahnya.
5. Overlay tumpang tindih hanya aktif di mode Skematik/Esri/OSM; tombol nonaktif di mode Google.

### Geometri

1. Peta → pilih persil → “Edit geometri” (mode Esri/OSM).
2. Tarik titik, klik “Selesai”; isi alasan. Simpan berhasil dan muncul di tab Geometri.
3. Coba buat self-intersection/overlap > ambang → simpan ditolak dengan pesan.
4. Tab Geometri → Restore versi sebelumnya; geometri kembali dan riwayat bertambah.
5. Split: pilih persil → Split → pilih arah/rasio → Split sekarang; dua anak muncul, induk diarsipkan.
6. Merge: buka tabel atribut → centang ≥2 persil berdekatan → “Gabungkan”; hasil satu bidang, sisanya diarsipkan.
7. Coba merge bidang terpisah → ditolak.

### Dokumen & gating

1. Pilih persil yang dokumen wajibnya belum terverifikasi → ubah status ke tahap berikutnya → ditolak dengan daftar dokumen.
2. Klik “Lengkapi dokumen persil ini” → halaman Dokumen dengan persil terpilih.
3. Verifikasi + setujui dokumen → transisi berhasil.
4. Admin: centang “Override dokumen” → transisi berhasil dan audit mencatat override.

### Notifikasi, pengaturan, PWA

1. Bell menampilkan jumlah notifikasi; klik item → halaman terkait.
2. Tandai semua dibaca; badge berkurang.
3. Pengaturan → ubah ambang/penegakan dokumen → simpan; dashboard/validasi mengikuti.
4. Backup/restore dari Pengaturan berhasil.
5. Build produksi → aplikasi dapat di-install (PWA); mode offline menampilkan banner dan data lokal tetap terbaca.

### Update SHP

1. Unggah ZIP SHP/GeoJSON → draft dibuat.
2. Ringkasan diff (baru/geometri/atribut/hilang/konflik) benar.
3. Tolak satu perubahan → publish tidak menerapkannya.
4. Konflik pending → publish diblokir.
5. Publish → geometri/atribut berubah; **status, progres, nilai, dokumen tidak berubah**.
6. Rollback → perubahan kembali; versi sebelumnya aktif.
7. Excel tanpa geometri untuk kode baru → tercatat konflik, bukan diam-diam dilewati.
8. File > 10 GB ditolak; file > 200 MB ditolak untuk parse browser (pesan pipeline offline); 80–200 MB memberi peringatan memori; > 20.000 fitur ditolak.

### Dokumen

1. Checklist tahap menampilkan dokumen wajib dan yang kurang.
2. Unggah PDF → versi baru, status “Diunggah”.
3. Verifikasi → “Terverifikasi”; Setujui → “Disetujui”.
4. Pratinjau PDF/gambar bekerja; unduh bekerja.
5. Kelengkapan dashboard berubah setelah unggah (keberadaan file); status verifikasi terpisah.
6. Filter Project mengganti daftar persil dan sinkron dengan selector site di topbar.
7. Filter Kelengkapan “Kurang dokumen” hanya menampilkan persil dengan dokumen wajib belum lengkap; “Lengkap” sebaliknya.
8. Kombinasi project + kelengkapan + pencarian menghasilkan daftar yang benar.

### Peran & audit

1. Ganti peran → data tetap ada (tidak reset).
2. Pengguna non-admin tidak bisa menambah/mengubah user.
3. Setiap aksi menulis entri di Riwayat Aktivitas.

### Backup

1. Backup project → ZIP berisi `data.json` + dokumen.
2. Reset data contoh → data awal.
3. Impor backup → data dan dokumen kembali.

## Data uji yang disarankan

- ZIP SHP dengan `.prj` TM-3/UTM.
- GeoJSON dengan kode ganda (konflik).
- Excel atribut dengan kode valid + kode baru tanpa geometri.
- File > 10 GB (uji penolakan), file > 200 MB (uji penolakan parse browser).
- PDF/gambar > 5 MB (uji kuota).
- Dataset 5.000 persil sintetis untuk performa.

## Kriteria terima

- `npm run build` lulus tanpa error TypeScript.
- Tidak ada `pageerror` pada smoke test.
- Semua tombol yang terlihat bekerja.
- Tidak ada label “simulasi” di UI.
- Angka dashboard dapat ditelusuri ke data (aksi audit + query Dexie).

## Yang belum tercakup

- Unit test formal (Vitest) dan E2E regresi penuh.
- Uji aksesibilitas otomatis (axe).
- Uji beban 100k persil.
- Uji lintas browser (baru diuji Chromium).
