# Operasi: server, backup, restore

Status: alur backup dan restore diuji di laptop pengembangan dengan database sementara. Deployment Docker belum pernah dijalankan sesuai larangan pengguna, jadi langkah container belum terbukti.

## Aturan dasar

- Satu proses aplikasi, satu file database di disk lokal persistent. Jangan SMB/NFS/folder sinkronisasi cloud.
- Jangan serverless, jangan replica, jangan dua container berbagi file SQLite.
- Database aktif dalam mode WAL: jangan menyalin `wedding.db` langsung saat aplikasi hidup. File `.db` saja bisa kehilangan transaksi yang masih di WAL.

## Backup

```sh
DATABASE_PATH=/srv/wedding-planner/data/wedding.db \
BACKUP_DIR=/srv/wedding-planner/backups \
pnpm backup
```

Script memakai `VACUUM INTO` pada koneksi read-only, lalu membuka file hasil untuk `integrity_check` dan menghitung tabel. Backup lebih muda dari `BACKUP_RETENTION_DAYS` dipertahankan, sisanya dihapus. Opsi: `--keep N`, `--label teks`.

Verifikasi manual isi backup:

```sh
BACKUP_DIR=/srv/wedding-planner/backups node scripts/check-backup.mjs
```

Diverifikasi: integrity `ok`, 0 pelanggaran foreign key, jumlah user dan member sesuai, tabel `payments` ada.

Jadwalkan backup harian di luar aplikasi (cron host). Contoh:

```
15 2 * * * cd /srv/wedding-planner && DATABASE_PATH=/srv/wedding-planner/data/wedding.db BACKUP_DIR=/srv/wedding-planner/backups pnpm backup >> /var/log/wedding-backup.log 2>&1
```

Salin hasil backup ke lokasi lain secara berkala; backup di disk yang sama tidak melindungi dari kerusakan disk.

## Restore

1. Hentikan aplikasi (agar tidak ada penulis lain).
2. Simpan database lama: `mv data/wedding.db data/wedding.db.broken` dan hapus `wedding.db-wal` serta `wedding.db-shm` lama.
3. Salin backup: `cp backups/wedding-<stamp>.db data/wedding.db`.
4. Pastikan pemilik file sesuai user aplikasi.
5. Jalankan `node scripts/check-backup.mjs` terhadap file itu, atau cek `PRAGMA integrity_check`.
6. Start aplikasi dan uji login, lalu `PRAGMA foreign_key_check` lewat sqlite.

Diverifikasi: database hasil restore dari backup dipakai server dan login pengguna berhasil.

## Trade-off WAL

`journal_mode=WAL`, `busy_timeout=5000`, `synchronous=NORMAL`. NORMAL tahan terhadap crash aplikasi; crash OS atau listrik dapat menghilangkan transaksi terakhir. Set `SQLITE_SYNCHRONOUS=FULL` untuk durabilitas lebih kuat dengan biaya tulis sedikit lebih lambat.

## Docker

Dockerfile dan `docker-compose.yml` tersedia, tetapi tidak dijalankan di mesin ini (larangan pengguna). Langkah verifikasi pertama di server yang diizinkan: build image, cek kepemilikan named volume untuk UID 1000, jalankan migration, uji login, uji healthcheck, lalu pasang Cloudflare Tunnel di depan port loopback. Detail di `docs/DOCKER.md`.

## Tindakan darurat

- Aplikasi menolak start karena migration: periksa folder `drizzle/` ikut terdeploy dan `DATABASE_PATH` menunjuk direktori yang bisa ditulis.
- Database terkunci (`SQLITE_BUSY`): cari proses lain yang membuka file yang sama; hentikan duplikat.
- Lupa kata sandi: belum ada alur reset mandiri. Owner dapat membuat undangan baru hanya jika anggota aktif kurang dari dua; untuk kasus lain, reset manual terkontrol dengan menghapus baris sesi dan mengganti `password_hash` lewat script, dicatat di log aktivitas.
