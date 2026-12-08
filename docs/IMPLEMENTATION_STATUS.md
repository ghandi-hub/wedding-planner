# Implementation status

## Scope

Backend lengkap + API JSON teruji, UI Stitch selesai dibangun dan diverifikasi di browser. Tidak ada klaim kesiapan produksi (belum hardening DB, belum E2E Playwright, belum deploy).

## UI Stitch (selesai, dibangun dari `stitch_everafter_wedding_planner_platform/`)

- [x] Token desain Stitch diterapkan via `@theme` Tailwind 4 di `src/app.css` + kelas komponen (`.surface-card`, `.btn-*`, `.field`, `.pill`, `.nav-link`, `.icon-btn`, `.dialog`, `.menu-item`, `.cat-row`).
- [x] Semua font self-host di `static/fonts/` (Crimson Pro, Commissioner, Source Code Pro, Material Symbols subset dengan `rlig`); tanpa Google CDN, jalan offline.
- [x] App shell `src/routes/(app)/+layout.svelte`: sidebar `w-64`, header sticky, bottom nav mobile, kartu pasangan, hitung mundur, logout.
- [x] Enam halaman dengan form action nyata: `ringkasan` (ringkasan anggaran, tugas mendesak, vendor terpilih, log aktivitas), `anggaran` (kategori + item), `transaksi` (pembayaran + sumber dana), `vendor` (vendor + quote + compare/select), `tugas` (checklist + ubah status), `dokumen` (unggah/unduh/hapus, PDF/JPEG/PNG maks 10 MB).
- [x] Rute `login`, `setup`, `logout` dengan aksi server; pengguna anonim diarahkan.
- [x] Halaman `undang` (khusus owner): form undang pasangan lewat `createInvitation`, tautan `/invite/[token]` siap salin, status anggota aktif + sisa slot; halaman `invite/[token]` publik untuk menerima undangan (nama + kata sandi) lalu langsung membuat sesi. Kuota 2 anggota aktif dijaga; tautan sekali pakai, bisa berbatas hari (1-30) atau tanpa kedaluwarsa (`expires_at` NULL).
- [x] Ikon sidebar diverifikasi render 20x20 px; tanpa overflow horizontal.

## Discovery (backend, selesai)

- [x] Seluruh 14 dokumen handoff dibaca.
- [x] Audit folder app: backend parsial sudah ada, belum ada route aplikasi, tests awal, atau migration.
- [x] Node v24.11.1, pnpm 10.33.0, Docker CLI 28.0.4 tersedia.
- [x] Konflik dependency ditemukan: adapter-node 6 memerlukan SvelteKit 3 prerelease. Diganti adapter-node 5.5.8 untuk Kit 2.70.4; lockfile diperbarui.
- [x] Type error Argon2 ambient enum dan nullable timezone diperbaiki.
- [x] `pnpm run check`: 0 error, 1 warning karena belum ada file UI Svelte.
- [x] `pnpm run build`: sukses dengan adapter-node 5.5.8.
- [x] `pnpm run lint`: lulus (Prettier bersih).
- [x] `pnpm test`: 45 test di 8 file lulus.
- [x] Validasi lintas workspace pada payment (item, funding source, payer) dan budget item (kategori, vendor, owner, nominal safe integer >= 0); diuji.
- [x] Vendor/quote/checklist: validasi vendor, kategori, assignee dalam transaksi; rollback audit diuji.

## Quality gates (per UI Stitch, terbaru)

- [x] `pnpm run check`: 0 error, 0 warning.
- [x] `pnpm test`: 151 test / 16 file lulus.
- [x] `pnpm run build`: sukses adapter-node.
- [x] Prettier bersih.
- [x] Smoke browser (port 3315-3318, DB baru): setup/login/logout, semua form action UI terbukti (item Rp 85.000.000, pembayaran Rp 10.000.000, tugas, upload PDF, pilih quote), data muncul di halaman; anonim 401/303.

## Phases

- [ ] Phase 0: dokumentasi setup dan seluruh quality gates.
- [x] Phase 1: UI Stitch selesai (app shell, 6 halaman, login/setup/logout, font self-host, ikon render).
- [ ] Phase 2: final ERD/migrations, auth routes, session, invite dan membership integration.
- [ ] Phase 3: finance service audit dan tests; API belum tersedia.
- [ ] Phase 4: vendor/quote service audit dan tests; API belum tersedia.
- [ ] Phase 5: checklist service audit dan tests; API belum tersedia.
- [ ] Phase 6: dokumen private dan storage.
- [ ] Phase 7: dashboard dan polish.
- [ ] Phase 8: Docker runtime, backup/restore dan deployment teruji.

## Keputusan pengguna

- Satu sumber dana per pembayaran; split dicatat sebagai beberapa pembayaran.
- Planned, committed, dan paid (total pembayaran) dicatat sebagai angka terpisah.
- Maksimal dua anggota aktif; keduanya dapat melihat dan mengubah anggaran pribadi.
- Dokumen PDF, JPEG, PNG maksimal 10 MB per file.
- Dockerfile dan Compose boleh dibuat, tetapi Docker tidak boleh dijalankan di laptop ini.
- Desain UI dari Stitch (`stitch_everafter_wedding_planner_platform/`) sudah tersedia dan diterapkan.

Migration, auth API, dan API finance/vendor/checklist/documents sudah dikerjakan dan teruji. UI Stitch selesai. Rincian formula dashboard selain pemisahan angka masih perlu ditetapkan dari spesifikasi.

## Known limitations

Build sukses dan smoke test tidak sama dengan siap produksi. Yang sudah terbukti:

- Migration jalan saat start; setup/login/logout/me; undangan dan penerimaan; rate limit (429 setelah 8 percobaan); penolakan lintas situs tanpa Origin yang cocok; backup `VACUUM INTO` dan restore sampai login berhasil.
- Smoke HTTP penuh pada `node build` (port 3314, DB baru): setup salah token `403`, setup benar `201`, setup kedua `409`; `/api/auth/me` -> `owner`; kategori anggaran `201`; item `201`; sumber dana `201`; pembayaran `201` dan muncul di `GET /api/payments`; nominal negatif `400`; id asing `400` "tidak ditemukan di workspace ini"; `DELETE` pembayaran tanpa body `200` lalu `404`; vendor `201`; dua quote `201`; compare `200`; select `200`; kategori checklist `200`; tugas `201`; status `done` `200`; upload PNG `201`; download `200` `image/png` `attachment` dengan byte identik; hapus `200` lalu `404`; PNG palsu `415`; PDF berisi byte PNG `415`; logout `200`; `/me` `401`. Nol respons 5xx.
- Endpoint API tak dikenal kini menjawab JSON `404` (catch-all `src/routes/api/[...rest]`), dan error API tidak lagi dirender sebagai halaman HTML.

Yang belum terbukti atau belum ada: docker build dan runtime, Cloudflare Tunnel, E2E Playwright di browser, serta hardening constraint (CHECK enum, komposit FK per wedding, batas dua anggota di DB).

Audit finance: otorisasi aktor sudah di route (session + membership), dan validasi cross-workspace berjalan di dalam transaksi. Agregasi laporan dan pagination daftar masih sederhana; perlu audit lanjutan sebelum volume data besar.
