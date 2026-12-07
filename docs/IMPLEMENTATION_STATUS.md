# Implementation status

## Scope

Backend dan tests dahulu. UI menunggu desain Stitch sesuai jawaban pengguna. Tidak ada klaim persetujuan desain atau kesiapan produksi.

## Discovery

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

## Phases

- [ ] Phase 0: dokumentasi setup dan seluruh quality gates.
- [ ] Phase 1: UI ditunda menunggu Stitch.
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
- UI tetap ditunda sampai desain Stitch tersedia.

Migration dan auth API sedang dikerjakan. Rincian formula dashboard selain pemisahan angka masih perlu ditetapkan dari spesifikasi.

## Known limitations

Build sukses dan smoke test tidak sama dengan siap produksi. Yang sudah terbukti: migration jalan saat start, setup/login/logout/me, undangan dan penerimaan, rate limit (429 setelah 8 percobaan), penolakan lintas situs tanpa Origin yang cocok, serta backup `VACUUM INTO` dan restore sampai login berhasil.

Yang belum terbukti atau belum ada: UI, docker build dan runtime, Cloudflare Tunnel, upload dokumen, route bisnis anggaran/vendor/checklist, dashboard, E2E Playwright, serta hardening constraint (CHECK enum, komposit FK per wedding, batas dua anggota di DB).

Audit finance belum lengkap: authorization aktor pada layanan operasional masih mengandalkan pemanggil/route. Update/delete pembayaran belum diuji menyeluruh; funding source mutations dan agregasi perlu audit lanjutan. Test memakai schema fixture minimal, belum migration final. Jangan expose layanan sampai route, validasi, migration, dan tes integrasi lengkap.
