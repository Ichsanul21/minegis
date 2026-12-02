# 08 — Local Persistence

## Prinsip

Satu database untuk semua peran. **Peran bukan bagian dari data** — disimpan di `localStorage` (`minegis.role`, `minegis.site`). Mengganti peran hanya mengubah tampilan/izin, tidak menyentuh data.

## Alur seed

```
App mount
  → ensureSeed()
      → jika appState.seeded → selesai
      → jika parcels > 0 → tandai seeded
      → selain itu seedAll() (satu promise, aman StrictMode)
```

Seed hanya sekali. Tombol **Reset data contoh** memanggil `reseed()` secara eksplisit.

## Penyimpanan

| Data | Lokasi |
|---|---|
| Persil, owner, riwayat, versi, audit, user | IndexedDB (Dexie) |
| Dokumen | `Blob` di tabel `documents` |
| Peran, site aktif | `localStorage` |
| Tidak ada | server/cloud |

## Kuota & kehilangan data

- Kuota IndexedDB bergantung browser dan ruang disk.
- “Clear site data” / mode incognito menghapus data.
- **Backup project** (ZIP) adalah satu-satunya cara memindahkan/menyelamatkan data.
- Seed menyertakan PDF contoh kecil; unggahan pengguna bisa jauh lebih besar.

## Multi-tab

Dexie menangani transaksi lintas tab. `useLiveQuery` memperbarui UI saat data berubah. Belum ada `BroadcastChannel` eksplisit; perubahan tetap terlihat karena query reaktif.

## Migrasi skema

```ts
db.version(2).stores({ ... }).upgrade(async (tx) => { ... });
```

Aturan:
- Jangan mengubah versi 1; tambahkan versi baru.
- Uji upgrade dengan database lama (browser yang sudah pernah membuka aplikasi).
- Backup sebelum migrasi besar.

## Menuju backend

UI mengakses data lewat modul domain (`db`, `actions`, `datasets`). Saat backend tersedia:

1. Buat `HttpRepository` dengan bentuk data sama (`types.ts`).
2. Ganti pemanggilan `db.*` di `actions`/`datasets`/halaman dengan repository.
3. Pindahkan `PERMISSIONS` ke server; UI hanya menyembunyikan.
4. Pindahkan file dari Blob ke object storage.
5. Kontrak REST: lihat `15-api-contract.md`.
