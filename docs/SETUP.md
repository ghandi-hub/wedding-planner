# Setup lokal

Terverifikasi di Windows 11, Node v24.11.1, pnpm 10.33.0. Tidak dipakai untuk produksi.

## 1. Prasyarat

- Node.js 24 LTS dan pnpm 10.
- Toolchain C++ hanya bila `better-sqlite3` atau `@node-rs/argon2` tidak punya prebuilt binary untuk platform Anda.

## 2. Instalasi

```sh
cd app
pnpm install --frozen-lockfile
cp .env.example .env
```

Isi `.env`:

- `DATABASE_PATH` dan `UPLOAD_DIR`: disk lokal, bukan folder sinkronisasi cloud atau network share.
- `SETUP_TOKEN`: acak, minimal 16 karakter. Kosongkan untuk menonaktifkan endpoint setup setelah akun pertama ada.
- `APP_ORIGIN`: origin publik. Di development `http://localhost:5173`.
- `ORIGIN`: wajib saat menjalankan `node build` tanpa compose, nilainya **sama persis** dengan `APP_ORIGIN`. adapter-node memakai ini untuk menyusun `event.url`; kalau berbeda, form POST multipart ditolak SvelteKit sebagai cross-site.
- `IP_HASH_SECRET`: untuk rate limit tanpa menyimpan IP mentah.

Bangkitkan token:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

## 3. Migration

Migration dijalankan otomatis saat server start (`hooks.server.ts` memanggil `runMigrations`). Untuk membuat migration baru setelah mengubah `schema.ts`:

```sh
pnpm db:generate
```

Folder `drizzle/` wajib ikut terdeploy.

## 4. Menjalankan

```sh
pnpm dev            # http://localhost:5173
pnpm build && pnpm start   # build produksi lokal
```

## 5. Membuat akun pertama

Tidak ada akun demo dan tidak ada registrasi publik. Akun pertama hanya bisa dibuat lewat endpoint setup dengan `SETUP_TOKEN`:

```sh
curl -sS -X POST http://localhost:5173/api/auth/setup \
  -H 'Content-Type: application/json' -H 'Origin: http://localhost:5173' \
  -d '{"token":"<SETUP_TOKEN>","displayName":"Nama Anda","email":"anda@example.com","password":"kata-sandi-panjang-1"}'
```

Setelah akun pertama ada, setup menutup diri sendiri (`409`). Pasangan bergabung lewat undangan yang dibuat owner:

```sh
curl -sS -X POST http://localhost:5173/api/invitations \
  -H 'Content-Type: application/json' -H 'Origin: http://localhost:5173' -b cookies.txt \
  -d '{"email":"pasangan@example.com","expiresInDays":7}'
```

Setelah setup selesai, hapus `SETUP_TOKEN` dari `.env` lalu restart.

## 6. Kualitas

```sh
pnpm run check   # svelte-check
pnpm run lint    # prettier
pnpm test        # vitest
pnpm run build
```

## Masalah umum

- `Cannot find module better-sqlite3`: prebuilt binary tidak tersedia; pasang build tools lalu `pnpm rebuild better-sqlite3`.
- `FOREIGN KEY constraint failed`: jalankan lewat service, bukan insert mentah; validasi workspace dilakukan di service.
- `Setup sudah ditutup`: sudah ada user; pakai login atau undangan.
- `Permintaan lintas situs ditolak`: header `Origin` harus sama dengan `APP_ORIGIN`.
- Port dipakai: `PORT=3001 pnpm start`.
