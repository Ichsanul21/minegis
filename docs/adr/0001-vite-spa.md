# ADR-0001 — Vite SPA, bukan Next.js

**Status:** diterima · **Tanggal:** 2026-11-27

## Konteks

Produk v1.0 adalah frontend-only/local-first. Tidak ada API, SSR, atau server runtime. Map engine utama (`@arcgis/core`) berat dan hanya boleh berjalan di klien.

## Keputusan

Gunakan **Vite + React + TypeScript** sebagai SPA statis.

## Alasan

- Tidak butuh SSR/route server.
- `@arcgis/core` menghindari masalah SSR/`window` di Next.js.
- Build statis sederhana (deploy ke hosting apa pun).
- Waktu startup dev cepat.

## Konsekuensi

- Tidak ada server routing/SEO; tidak relevan untuk aplikasi internal.
- Jika backend dibutuhkan, API dipanggil langsung dari SPA (CORS) atau dipisah.
- Migrasi ke Next.js kelak memungkinkan tetapi tidak diperlukan.
