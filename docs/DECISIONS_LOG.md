# Catatan keputusan implementasi

- Pengguna memilih backend dan pengujian terlebih dahulu. UI menunggu desain Stitch; belum ada desain final disetujui.
- adapter-node 6.0.6 tidak kompatibel dengan SvelteKit 2.70.4: peer dependency meminta Kit 3 prerelease dan build gagal. Adapter diganti ke 5.5.8; build berhasil.
- Pengguna memilih default: satu sumber dana per pembayaran; pembayaran dengan sumber berbeda dicatat terpisah. Nilai planned, committed, dan paid (jumlah pembayaran) dipisahkan.
- Maksimal dua anggota aktif. Anggaran pribadi terlihat dan dapat diubah kedua anggota.
- Dokumen: PDF, JPEG, PNG maksimal 10 MB per file. Validasi konten dan akses privat wajib saat implementasi.
- Pengguna melarang Docker dijalankan di laptop ini. Buat konfigurasi saja; uji runtime di server yang diizinkan.
