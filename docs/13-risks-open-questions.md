# 13 — Risiko & Pertanyaan Terbuka

## Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Klien mengira ini multi-user/aman | Ekspektasi salah saat UAT | Sampaikan batasan v1.0 di `10-limitations-security.md` |
| Data hilang karena clear browser | Kehilangan pekerjaan | Backup ZIP rutin; edukasi pengguna |
| Kuota Google/Esri habis | Basemap gagal | Quota cap + fallback ke mode lain |
| API key bocor | Tagihan/penyalahgunaan | Restrict referrer, rotasi, monitoring |
| SHP merusak data progres | Data tidak konsisten | Aturan publish; diff review; audit |
| Konflik kode/NIB | Persil ganda | Tandai `CONFLICT`, wajib review |
| CRS/encoding data klien | Luas/posisi salah | Validasi `.prj`, cek nama pemilik, audit data awal |
| Perbedaan luas surat/ukur/geometri | Sengketa angka | Tiga field + flag > 5% |
| Performa > 5.000 persil | UI lambat | Generalisasi/klaster; backend tile |
| Deteksi tumpang tindih O(n²) | Dashboard melambat pada dataset besar | Prefilter bbox; backend/spatial index >1.500 persil |
| Shp-write lama | Ekspor SHP gagal | Fallback GeoJSON; pertimbangkan `@mapbox/shp-write` |
| Browser IndexedDB penuh | Upload gagal | Batas ukuran, kompresi, OPFS/backend |
| Gating dokumen/role hanya di klien | Dapat dilewati DevTools | Terima sebagai batasan frontend; backend fase 2 |
| PWA offline tanpa basemap | Peta kosong saat offline | Banner offline; cache data lokal |

## Pertanyaan terbuka

1. Jumlah persil & site sebenarnya?
2. Sumber data awal (SHP/Excel/sertifikat) dan CRS aslinya?
3. Apakah pelacakan pembayaran/nilai masuk lingkup fase berikutnya?
4. Hosting: on-prem, VPS, atau cloud? (menentukan backend)
5. Siapa pemilik API key Esri/Google?
6. Kebutuhan offline site tambang?
7. Integrasi ERP/keuangan/BPN?
8. Definisi resmi tahap & bobot progres per site?
9. Retensi dokumen & kebijakan NIK (UU PDP)?
10. SLA support dan siapa admin sistem?
11. Apakah perlu split/merge persil pada fase 1 backend?
12. Apakah perlu citra historis (Esri Wayback/Planet) untuk due diligence?

## Keputusan yang sudah dikunci

- Frontend-only, Vite + React + TS, Dexie.
- ArcGIS SDK untuk Esri/OSM; Google Maps JS API untuk mode Google.
- Satu dataset lokal; role di `localStorage`; data tidak per-role.
- SHP tidak menimpa status/progres/nilai.
- Dokumentasi jujur; UI tanpa label simulasi.
