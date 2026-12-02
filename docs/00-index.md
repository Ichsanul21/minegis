# 00 — Indeks Dokumen

Dokumen ini adalah baseline **v1.0 frontend-only**. Status implementasi mengacu pada kode di `src/`.

| Dok | Isi | Status |
|---|---|---|
| [01-product-brief](01-product-brief.md) | Latar belakang, tujuan, aktor, lingkup | Final |
| [02-requirements](02-requirements.md) | FR/NFR + status implementasi | Final |
| [03-workflow](03-workflow.md) | State machine, izin transisi, aturan | Final |
| [04-data-model](04-data-model.md) | Skema Dexie, field, indeks, migrasi | Final |
| [05-gis-browser](05-gis-browser.md) | CRS, area, geometri, keterbatasan browser | Final |
| [06-basemap](06-basemap.md) | Esri/OSM/Google, kuota, fallback, lisensi | Final |
| [07-import-export](07-import-export.md) | Pipeline SHP/GeoJSON/Excel, diff, publish | Final |
| [08-local-persistence](08-local-persistence.md) | Dexie, seed, role, dokumen, backup | Final |
| [09-architecture](09-architecture.md) | Arsitektur SPA, folder, backend-readiness | Final |
| [10-limitations-security](10-limitations-security.md) | Batasan, keamanan, privasi | Final |
| [11-testing-uat](11-testing-uat.md) | Build, smoke test, skenario UAT | Final |
| [12-roadmap](12-roadmap.md) | Fase, estimasi, rencana backend | Final |
| [13-risks-open-questions](13-risks-open-questions.md) | Risiko & keputusan terbuka | Living |
| [14-glossary](14-glossary.md) | Istilah | Final |
| [15-api-contract](15-api-contract.md) | Kontrak REST untuk backend nanti | Draft |

**ADR**
- [0001 — Vite SPA](adr/0001-vite-spa.md)
- [0002 — Dua engine basemap](adr/0002-two-engine-basemap.md)
- [0003 — IndexedDB local-first](adr/0003-indexeddb-local-first.md)

**Desain**
- [Design system](design/design-system.md)
- [Wireframes](design/wireframes.md)
- [User flows](design/user-flows.md)
- [UI spec](design/ui-spec.md)

## Legenda status

- ✅ **Berfungsi penuh** di frontend (data lokal).
- ⚠️ **Terbatas/simulasi** — perilaku ada, tetapi bukan jaminan keamanan/operasional.
- ❌ **Belum ada** — memerlukan backend atau fase berikutnya.
