# ADR-0003 — IndexedDB local-first (Dexie)

**Status:** diterima · **Tanggal:** 2026-11-27

## Konteks

Backend belum ada, tetapi produk harus dapat dipakai dan diserahkan. Data mencakup persil, geometri, riwayat, versi SHP, dokumen (Blob), dan audit.

## Keputusan

Gunakan **Dexie/IndexedDB** sebagai satu-satunya penyimpanan data. Peran dan site aktif disimpan di `localStorage`.

## Alasan

- Tersedia di semua browser modern, kapasitas lebih besar dari localStorage.
- Mendukung Blob (dokumen) dan transaksi (publish atomik).
- API reaktif (`useLiveQuery`) cocok dengan React.
- Lebih sederhana dan stabil daripada SQLite WASM/OPFS untuk kebutuhan query sederhana.

## Konsekuensi

- Data per browser; tidak ada sinkronisasi.
- Tidak ada keamanan/otorisasi nyata.
- Perlu backup manual (ZIP).
- Migrasi skema harus berhati-hati (`db.version(n).upgrade`).

## Alternatif yang ditolak

- **SQLite WASM + OPFS**: lebih kompleks (worker, header COOP/COEP, locking), tanpa manfaat signifikan untuk query sederhana.
- **Turso/D1 langsung dari browser**: mengekspos kredensial DB; tidak aman.
