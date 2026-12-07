# Catatan keputusan implementasi

- Pengguna memilih backend dan pengujian terlebih dahulu. UI menunggu desain Stitch; belum ada desain final disetujui.
- adapter-node 6.0.6 tidak kompatibel dengan SvelteKit 2.70.4: peer dependency meminta Kit 3 prerelease dan build gagal. Adapter diganti ke 5.5.8; build berhasil.
- Pertanyaan model keuangan, batas anggota, visibilitas anggaran, dan dokumen belum dijawab. Rekomendasi bukan keputusan pengguna. Jangan menganggapnya telah disetujui.
