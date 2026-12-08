# EverAfter Wedding Planner

Aplikasi perencana pernikahan mandiri (self-hosted): ringkasan pernikahan, anggaran, transaksi, vendor, tugas, dan dokumen. Satu file database SQLite, Node runtime, tanpa layanan eksternal.

## Stack

- Node.js 24 LTS, pnpm 10.
- SvelteKit 2 + adapter-node 5, Svelte 5 (runes), TypeScript strict, Tailwind CSS 4.
- SQLite lokal via better-sqlite3, Drizzle ORM, Zod, Argon2id.

## Halaman

- `/ringkasan` ringkasan pernikahan, kartu angka utama, edit detail pernikahan.
- `/anggaran` item anggaran per kategori, sumber dana, dialog detail kategori, edit item.
- `/transaksi` catat pembayaran per item, sumber dana.
- `/vendor` vendor dan penawaran.
- `/tugas` checklist tugas.
- `/dokumen` unggah dokumen (PDF/JPEG/PNG, maks 10 MB).

Fitur UI: dialog modal dengan tutup via tombol, klik backdrop, dan Escape; menu aksi titik tiga per item (tutup klik di luar/Escape, z-index tertinggi); keterangan berbentuk URL otomatis jadi tautan klik (10 karakter pertama + `…`, target `_blank`, rel="noopener noreferrer").

## Menjalankan

```sh
pnpm install --frozen-lockfile
pnpm run check
pnpm test
pnpm run build

DATABASE_PATH=../data/everafter.db \
UPLOAD_DIR=../data/uploads \
APP_ORIGIN=http://localhost:3000 \
ORIGIN=http://localhost:3000 \
NODE_ENV=production \
node build
```

Wajib: `APP_ORIGIN` dan `ORIGIN` harus identik (validasi CSRF SvelteKit). Migrasi database berjalan otomatis saat server start dari `drizzle/`.

## Pengembangan

```sh
pnpm dev
```

Jangan gunakan database produksi untuk pengembangan.

## Pemeriksaan

```sh
pnpm run check    # svelte-check
pnpm run lint
pnpm test         # vitest, 150 test
```

## Docker

`Dockerfile` dan `docker compose` tersedia, lihat `docs/DOCKER.md`.

## Keamanan dan penyimpanan

- Semua akses workspace melewati session dan membership guard, dibatasi `wedding_id`.
- SQLite menggunakan foreign_keys, WAL, busy_timeout 5000 dan synchronous=NORMAL. Set SQLITE_SYNCHRONOUS=FULL untuk durability lebih kuat.
- Database wajib pada disk lokal persistent, bukan SMB/NFS/folder sinkronisasi cloud. Satu proses server aktif.
- Jangan commit `.env`, database, uploads, backups atau secret.
- Backup via SQLite Online Backup API atau VACUUM INTO, bukan salin file utama saat WAL aktif.

## Status

Backend dan UI Stitch selesai. Tersisa: E2E Playwright, DB hardening, backup/restore otomatis. Lihat `docs/IMPLEMENTATION_STATUS.md`.
