# Proposal MineGIS by Alenkosa

## File

- `index.html` — deck HTML 16:9 (buka langsung di browser).
- `Alenkosa-MineGIS-Proposal.pdf` — hasil ekspor 22 halaman.
- `assets/brand/` — logo Alenkosa (hitam/putih).
- `assets/shots/` — screenshot fitur dari aplikasi.
- `assets/portfolio/` — screenshot SAMARISK, Bunga Teratai, dan Terra Impact.
- `assets/contact/` — QR WhatsApp untuk slide penutup.
- `assets/legal/` — dokumen NIB CV Alenkosa dan hasil olahannya.

## Navigasi

- `→` / `↓` / `Space` / scroll — slide berikutnya.
- `←` / `↑` — slide sebelumnya.
- `Home` / `End` — awal / akhir.
- Swipe kiri/kanan di perangkat sentuh.

## Regenerate

```bash
npm run proposal:portfolio  # kompres screenshot portofolio
npm run proposal:qr         # buat QR WhatsApp
npm run proposal:legal      # olah screenshot NIB
npm run proposal:shots      # screenshot aplikasi (butuh dev server :5173)
npm run proposal:pdf        # ekspor PDF 22 halaman
npm run proposal            # semua langkah di atas
```

`assets/portfolio/samarisk.png` dan `assets/portfolio/bungateratai.png` adalah sumber mentah. Skrip portofolio menghasilkan versi `.jpg` yang dipakai deck. `assets/legal/nib-source.png` adalah sumber NIB; skrip legal menghasilkan `nib.jpg`.

## Catatan

- Deck memakai data seed lokal; tidak ada data pribadi nyata.
- Tidak ada watermark overlay di aplikasi maupun PDF. Logo Alenkosa tetap ada di sidebar, cover, dan footer slide.
- Screenshot Bunga Teratai masih memuat watermark copyright Alenkosa dari build prototype.
- NIB dan NPWP ditampilkan atas permintaan pemilik usaha.
- Alamat dan kontak pada NIB diblur; hanya nama, NIB, NPWP, status, dan tanggal terbit yang ditampilkan.
- Untuk mengubah warna/ukuran, edit CSS variables di bagian atas `index.html`.
