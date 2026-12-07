# Wedding Planner backend

Status: backend parsial, belum aplikasi siap pakai. UI sengaja ditunda sampai desain Stitch diterima. Lihat `docs/IMPLEMENTATION_STATUS.md` untuk blocker.

## Lingkungan

- Node.js 24 LTS, pnpm 10.
- SvelteKit 2 + adapter-node 5, Svelte 5, Tailwind CSS 4.
- SQLite lokal via better-sqlite3, Drizzle ORM, Zod, Argon2id.

## Pemeriksaan lokal

```sh
pnpm install --frozen-lockfile
pnpm run check
pnpm run lint
pnpm test
pnpm run build
```

Native better-sqlite3 membutuhkan prebuilt binary kompatibel atau toolchain C++ jika kompilasi diperlukan.

`pnpm dev` / `pnpm start` belum bisa menjadi alur operasional: hook startup membutuhkan migration yang belum difinalisasi, dan belum ada route aplikasi. Jangan gunakan database produksi untuk pengembangan.

## Keamanan dan penyimpanan

- Semua akses workspace harus melewati session dan membership guard.
- SQLite menggunakan foreign_keys, WAL, busy_timeout 5000 dan synchronous=NORMAL. NORMAL dapat kehilangan transaksi terakhir saat power/OS crash. Set SQLITE_SYNCHRONOUS=FULL untuk durability lebih kuat.
- Database aktif wajib pada disk lokal persistent. Jangan gunakan SMB/NFS atau folder sinkronisasi cloud. Satu proses server aktif, bukan serverless/replica.
- Jangan commit `.env`, database, uploads, backups atau secret.
- Backup wajib via SQLite Online Backup API atau VACUUM INTO, bukan salin file utama saat WAL aktif. Backup/restore belum dibuat atau diuji.

## Batas verifikasi

Unit tests backend tidak menggantikan auth/API/E2E tests. Migration final, Docker image, file upload, backup/restore dan alur HTTP belum selesai. Jangan expose app ke internet pada tahap ini.
