# ADR-0002 — Dua engine basemap

**Status:** diterima · **Tanggal:** 2026-11-27

## Konteks

Klien meminta tiga opsi basemap: Esri, OSM, dan Google. Google tidak menyediakan basemap resmi di ArcGIS SDK, dan memakai URL tile Google langsung melanggar ToS.

## Keputusan

- **Esri + OSM** dirender dengan **ArcGIS Maps SDK for JavaScript 5.x**.
- **Google** dirender dengan **Google Maps JS API** sebagai engine terpisah (read-only).
- Hanya satu engine aktif; engine di-lazy-load dan dihancurkan saat berganti mode.
- Mode **Skematik** (SVG) menjadi fallback tanpa jaringan/key.

## Alasan

- Patuh ToS.
- Esri/OSM berbagi satu SDK (widget, popup, grafis).
- Google tetap tersedia sesuai permintaan klien tanpa mengorbankan legalitas.

## Konsekuensi

- Dua implementasi overlay/popup; parity fitur tidak identik.
- Extent tidak tersinkron otomatis antar-engine (mode baru memakai extent awal dari bbox).
- Ukuran bundle besar; di-split dan dimuat sesuai mode.
