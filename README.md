# EverAfter

Aplikasi perencana pernikahan (wedding planner) yang di-hosting sendiri. Kelola anggaran, pembayaran, vendor, tugas, dan dokumen pernikahan dalam satu tempat, dengan satu file database SQLite.

## Daftar Isi

- [Fitur](#fitur)
- [Teknologi](#teknologi)
- [Prasyarat](#prasyarat)
- [Instalasi](#instalasi)
- [Konfigurasi](#konfigurasi)
- [Menjalankan](#menjalankan)
- [Testing](#testing)
- [Struktur Proyek](#struktur-proyek)
- [Deployment](#deployment)
- [Keamanan](#keamanan)
- [Lisensi](#lisensi)

## Fitur

- **Ringkasan** angka-angka utama pernikahan dan detail pernikahan yang bisa diedit.
- **Anggaran** per kategori dengan status rencana/terikat/dibayar, sumber dana, dan dialog rincian kategori.
- **Transaksi** pencatatan pembayaran per item anggaran, mendukung satu sumber dana per pembayaran.
- **Vendor** daftar vendor dan penawaran harga.
- **Tugas** checklist persiapan pernikahan.
- **Dokumen** unggah dokumen pendukung (PDF/JPEG/PNG, maks 10 MB per berkas).
- **Multi-anggota** dengan peran, undangan anggota via tautan, dibatasi maksimal 2 anggota aktif per pernikahan.
- UI responsif (mobile & desktop), dialog modal, dan tautan keterangan otomatis dapat diklik.

## Teknologi

| Bagian | Teknologi |
| --- | --- |
| Framework | SvelteKit 2, Svelte 5 (runes), TypeScript strict |
| Styling | Tailwind CSS 4, font self-hosted (Commissioner, Crimson Pro, Source Code Pro) |
| Database | SQLite via better-sqlite3, Drizzle ORM |
| Validasi | Zod |
| Autentikasi | Argon2id (@node-rs/argon2), session cookie |
| Runtime | Node.js 24 LTS, adapter-node |

## Prasyarat

- Node.js 24 LTS
- pnpm 10

## Instalasi

```sh
git clone <url-repositori>
cd app
pnpm install --frozen-lockfile
```

## Konfigurasi

Variabel lingkungan yang digunakan saat menjalankan build produksi:

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `DATABASE_PATH` | Ya | Lokasi file SQLite, mis. `../data/everafter.db` |
| `UPLOAD_DIR` | Ya | Folder penyimpanan dokumen terunggah |
| `APP_ORIGIN` | Ya | Origin aplikasi, mis. `http://localhost:3000` |
| `ORIGIN` | Ya | Harus identik dengan `APP_ORIGIN` (validasi CSRF SvelteKit) |
| `NODE_ENV` | Ya | Set `production` |

Migrasi database berjalan otomatis saat server pertama kali dijalankan.

## Menjalankan

### Pengembangan

```sh
pnpm dev
```

### Produksi

```sh
pnpm run build

DATABASE_PATH=../data/everafter.db \
UPLOAD_DIR=../data/uploads \
APP_ORIGIN=http://localhost:3000 \
ORIGIN=http://localhost:3000 \
NODE_ENV=production \
pnpm start
```

Server berjalan di `http://localhost:3000`.

## Testing

```sh
pnpm test        # jalankan semua test sekali (vitest)
pnpm test:watch  # mode watch
pnpm run check   # svelte-check, type check
pnpm run lint    # prettier --check
pnpm run format  # prettier --write
```

## Struktur Proyek

```text
app/
├── drizzle/                  # migrasi SQL (dibuat via drizzle-kit)
├── scripts/                  # utilitas (backup database)
├── src/
│   ├── lib/
│   │   ├── actions/          # Svelte action (tutup dialog/menu)
│   │   ├── components/       # komponen UI bersama
│   │   ├── server/
│   │   │   ├── auth/         # session & password
│   │   │   └── services/     # logika bisnis (budget, vendor, dll.)
│   │   ├── format.ts         # format angka/tanggal/URL
│   │   └── ...
│   ├── routes/
│   │   ├── (app)/            # halaman terproteksi: ringkasan, anggaran, transaksi,
│   │   │                     # vendor, tugas, dokumen
│   │   ├── login/            # halaman masuk
│   │   └── ...
│   ├── app.css               # design token & kelas utility
│   └── fonts.css             # @font-face font self-hosted
├── static/
│   └── fonts/                # berkas font
└── docs/                     # dokumentasi tambahan (status implementasi, docker)
```

### Perintah database

```sh
pnpm db:generate  # buat migrasi baru dari schema Drizzle
pnpm db:studio    # buka Drizzle Studio
pnpm backup       # backup database (SQLite Online Backup API)
```

## Deployment

Deployment Docker tersedia. Lihat `docs/DOCKER.md` untuk `Dockerfile` dan `docker compose`.

## Keamanan

- Semua akses data dibatasi `wedding_id` dari sesi yang tervalidasi (membership guard).
- SQLite dikonfigurasi dengan foreign_keys, WAL, busy_timeout 5000, synchronous=NORMAL.
- Jangan commit `.env`, database, folder uploads, backup, atau secret ke repositori.
- Database harus berada di disk lokal persisten (bukan SMB/NFS atau folder sinkronisasi cloud).
- Backup via SQLite Online Backup API atau VACUUM INTO, bukan menyalin file utama saat WAL aktif.

## Lisensi

Belum ditentukan.
