# 14 — Glosarium

| Istilah | Arti |
|---|---|
| **Persil / bidang** | Satu bidang tanah yang menjadi objek akuisisi. |
| **NIB** | Nomor Induk Bidang (BPN); belum menjadi field terpisah di aplikasi ini — kode persil dipakai sebagai kunci. |
| **SHM/SHGB/HGU/Girik** | Jenis hak atas tanah. |
| **IUP/IUPK** | Izin Usaha Pertambangan (Operasi Produksi/Khusus). |
| **Akuisisi / pembebasan** | Proses memperoleh tanah untuk kegiatan usaha. |
| **SHP** | ESRI Shapefile; kumpulan `.shp/.dbf/.shx/.prj`. |
| **RBI** | Rupabumi Indonesia; peta dasar/topografi. RBI 50K = skala 1:50.000. |
| **EEST** | Nama paket data sumber yang diberikan klien; isinya layer tutupan lahan RBI 50K. |
| **GeoJSON** | Format vektor berbasis JSON (RFC 7946). |
| **CRS** | Coordinate Reference System; WGS84 = EPSG:4326. |
| **TM-3** | Transverse Mercator 3° yang umum dipakai BPN. |
| **UTM** | Universal Transverse Mercator; Kalimantan umumnya zona 50S. |
| **Diff** | Perbandingan dataset baru vs tersimpan (baru/berubah/hilang). |
| **Publish** | Menerapkan hasil review diff secara atomik. |
| **Rollback** | Membatalkan versi terbit dan memulihkan kondisi sebelumnya. |
| **Arsip** | Menandai persil tidak aktif tanpa menghapus. |
| **Basemap** | Peta latar (citra/jalan); bukan data persil. |
| **MVT** | Mapbox Vector Tile; belum dipakai (butuh backend). |
| **S-curve** | Kurva kumulatif rencana vs realisasi. |
| **Variance** | Selisih realisasi terhadap target. |
| **RPO/RTO** | Recovery Point/Time Objective (belum relevan tanpa server). |
| **Dexie** | Wrapper IndexedDB untuk aplikasi ini. |
| **Blob** | Objek biner untuk menyimpan file di IndexedDB. |
| **Tumpang tindih** | Irisan area antara dua bidang; dihitung dari geometri. |
| **Voronoi** | Pembagian ruang berdasarkan titik terdekat; dipakai seed untuk bidang tidak beraturan. |
| **Split / Merge** | Memecah satu bidang menjadi beberapa, atau menggabungkan beberapa bidang menjadi satu. |
| **Geometri history** | Riwayat snapshot geometri sebelum perubahan; dapat di-restore. |
| **Layer referensi** | GeoJSON eksternal (batas desa/IUP) yang ditampilkan tanpa mengubah data persil. |
| **PWA** | Progressive Web App; shell dapat di-install/offline. |
| **UU PDP** | Undang-Undang Perlindungan Data Pribadi. |
