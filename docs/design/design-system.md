# Design System — MineGIS

## Prinsip

1. **Executive-first** — angka dan progres lebih dulu; peta adalah alat pendukung.
2. **Comfortable-compact** — padat informasi, tetapi rapi; bukan dashboard kosong, bukan dinding angka.
3. **Tenang & kredibel** — warna hanya untuk status/peringatan; satu CTA utama per layar.
4. **Setiap kartu punya konteks** — nilai utama + delta/periode/sumber.
5. **Tidak ada tombol mati** — semua aksi yang tampil bekerja.

## Token

| Token | Nilai |
|---|---|
| Font judul | Plus Jakarta Sans (600–800) |
| Font isi | Inter (400–700) |
| Angka | `font-variant-numeric: tabular-nums` |
| Latar | `#f6f7f9` |
| Permukaan | `#ffffff` |
| Permukaan sekunder | `#f8fafc` |
| Border | `#e5e9ef` (kuat `#d3dae3`) |
| Teks | `#0f172a` |
| Muted | `#64748b` |
| Primary | `#166534` / hover `#14532d` |
| Primary soft | `#ecfdf3` |
| Accent/warning | `#b45309` |
| Danger | `#b91c1c` |
| Info | `#1d4ed8` |
| Radius | 8 (input/chip), 12 (kartu), 16 (panel) |
| Shadow | `0 1px 2px rgba(15,23,42,.06)`; besar `0 16px 40px rgba(15,23,42,.14)` |
| Spacing | kelipatan 4 |

Sidebar gelap `#0d1b13` dengan aksen hijau; konten terang.

## Palet status

| Status | Warna | Soft | Pola peta |
|---|---|---|---|
| Identifikasi | `#64748b` | `#f1f5f9` | titik |
| Sosialisasi | `#475569` | `#f1f5f9` | titik |
| Inventarisasi | `#c2410c` | `#fff7ed` | garis miring |
| Penilaian | `#b45309` | `#fffbeb` | garis miring |
| Musyawarah | `#6d28d9` | `#f5f3ff` | solid |
| Pembayaran | `#1d4ed8` | `#eff6ff` | solid |
| Pelepasan | `#0f766e` | `#f0fdfa` | solid |
| Selesai | `#15803d` | `#f0fdf4` | solid |
| Bermasalah | `#b91c1c` | `#fef2f2` | silang |
| Ditunda | `#78716c` | `#fafaf9` | titik renggang |
| Dibatalkan | `#44403c` | `#f5f5f4` | arsir |

Status tidak boleh dibedakan hanya lewat warna: selalu ada label/ikon.

## Densitas

| Elemen | Comfortable | Compact |
|---|---|---|
| Padding halaman | 22–24 px | 16 px |
| Padding kartu | 18–20 px | 14 px |
| Gap grid | 14–16 px | 12 px |
| Baris tabel | 40–44 px | 36 px |
| Nilai KPI | 28–32 px | 24 px |
| Tinggi chart | 240–260 px | 220 px |
| Font label | 11–12 px | 10.5–11 px |

Toggle densitas belum diekspos di UI v1.0; token sudah disiapkan.

## Tipografi

- H1 halaman: 20–22 px, 800.
- Judul kartu: 14 px, 700.
- Sub kartu: 11.5 px, muted.
- Nilai KPI: 28 px, 700, letter-spacing -0.02em.
- Label tabel: 10.5 px uppercase, letter-spacing .05em.
- Body/tabel: 12.5–13 px.

## Komponen

| Komponen | Aturan |
|---|---|
| KPI card | 1 metrik utama + 1 delta + sparkline opsional |
| Status chip | titik warna + label pendek; soft background |
| Progress bar | tinggi 5–6 px, warna status atau primary |
| S-curve | maks 2 seri; gridline tipis; anotasi target |
| Donut | maks 8 segmen; legend di samping |
| Tabel | header sticky, hover halus, angka rata kanan |
| Filter | panel kiri dengan jumlah per opsi |
| Drawer | kanan, 380 px, tab (Ringkasan/Riwayat/Dokumen) |
| Diff chip | warna per tipe perubahan |
| Dropzone | dashed, drag state hijau |
| Alert | info/warn/danger/ok, ikon + teks |
| Empty state | ikon, judul, satu aksi |

## Chart

- Tanpa gradien mencolok; area fill maks 8% opacity.
- Jangan menampilkan lebih dari 2 sumbu/seri.
- Angka ringkas (`ha`, `%`) di label; detail di tooltip.
- Warna chart mengikuti palet status atau primary.

## Aksesibilitas

- Kontras teks ≥ 4.5:1; target sentuh ≥ 44 px.
- Fokus keyboard terlihat (ring hijau).
- `aria-label` pada tombol ikon.
- Status tidak hanya warna.
- Hindari teks < 11 px untuk informasi penting.

## Do / Don't

| Do | Don't |
|---|---|
| Satu CTA utama per layar | Banyak tombol primary bersaing |
| Muted untuk informasi sekunder | Semua teks hitam pekat |
| Divider untuk memisah | Kotak berlapis-lapis |
| Angka tabular | Angka tidak rata |
| Empty state dengan aksi | Halaman kosong tanpa penjelasan |
