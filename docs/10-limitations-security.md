# 10 — Batasan & Keamanan

Dokumen ini sengaja eksplisit. Label “simulasi/terbatas” hanya ada di dokumentasi, **tidak** ditampilkan di UI.

## Batasan produk v1.0

| Aspek | Kenyataan |
|---|---|
| Multi-user | Tidak ada. Data per browser/perangkat. |
| Sinkronisasi | Tidak ada; pindah data via ZIP backup. |
| Autentikasi | Tidak ada login; peran hanya pergantian tampilan. |
| Otorisasi | Dicek di UI; dapat dilewati lewat DevTools. |
| Audit | Lokal, dapat dihapus pengguna. |
| Notifikasi | Tidak ada email/WA. |
| Integrasi | Tidak ada ERP/BPN. |
| Skala | Nyaman ribuan persil; di atas itu perlu backend. |
| Offline | Shell bisa dibuka; basemap butuh jaringan. |
| Dokumen | Tersimpan di IndexedDB; kuota browser membatasi. |
| Desa di peta | Hanya label agregat (centroid persil), **bukan batas administratif**. Butuh dataset BIG untuk batas desa. |
| Layer referensi | Hanya GeoJSON; tidak mengubah data persil. |
| Cetak peta | Hanya mode Esri/OSM (screenshot ArcGIS). |
| PWA | App shell dapat offline; basemap dan citra tetap butuh koneksi. |
| Gating dokumen/role | Dicek di klien; dapat dilewati DevTools. |

## Keamanan

### Yang sudah dilakukan

- API key tidak di-hardcode; lewat env.
- Tidak memakai tile Google langsung (patuh ToS).
- Konten popup/dokumen dirender sebagai teks/Blob, bukan HTML mentah dari input.
- Tidak ada endpoint/server yang bisa dieksploitasi (tidak ada server).
- Nama file dokumen tidak dipakai sebagai path filesystem.

### Yang harus dilakukan saat produksi/backend

- Autentikasi (OIDC/Keycloak/NextAuth) + MFA untuk admin.
- Otorisasi server-side per site dan per aksi.
- Enkripsi at-rest untuk data pribadi (NIK, alamat, kontak).
- Masking NIK di UI/ekspor; hak subjek data (UU PDP).
- Pembatasan unduhan dokumen sensitif + watermark.
- Audit append-only dengan hash chain.
- Rate limit, validasi upload, pemindaian malware.
- Object storage dengan signed URL berumur pendek.

### API key di browser

Key memang publik. Wajib:
1. Batasi HTTP referrer/domain.
2. Pasang quota harian/bulanan.
3. Pisahkan key per lingkungan.
4. Rotasi jika bocor.

## Privasi

Data pemilik (nama, NIK, telepon) adalah data pribadi. Pada v1.0 data hanya ada di perangkat pengguna. Jangan memakai data klien nyata pada demo publik atau perangkat bersama. Untuk produksi, terapkan kebijakan retensi dan akses berbasis peran di server.

## Rekomendasi sebelum menyerahkan ke klien

1. Jelaskan bahwa ini **produk frontend single-user**.
2. Berikan panduan backup (ZIP) dan reset.
3. Gunakan API key milik klien.
4. Jangan mengklaim keamanan multi-user.
5. Sepakati fase backend untuk kebutuhan kolaborasi.
