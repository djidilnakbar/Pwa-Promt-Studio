# Prompt PWA — hasil integrasi PWA

## Struktur

- `index.html` — aplikasi utama, generator prompt, dan antarmuka asli.
- `manifest.webmanifest` — identitas PWA dan ikon.
- `sw.js` — cache app shell, cache runtime same-origin, dan fallback offline.
- `offline.html` — halaman cadangan ketika jaringan tidak tersedia.
- `pwa-install.js` — listener install awal, notifikasi install tunggal, countdown, dan swipe.
- `pwa-install.css` — tampilan notifikasi install.
- `pwa-register.js` — pendaftaran Service Worker dan pelaporan kegagalan.
- `icons/` — ikon PNG dan SVG yang sudah ada pada proyek.

## Menjalankan secara lokal

Service Worker tidak berjalan melalui `file://`. Jalankan server lokal dari folder proyek:

```bash
python -m http.server 8000
```

Buka `http://localhost:8000` di Chrome.

Untuk produksi, hosting wajib menggunakan HTTPS. Jika website dipasang di subfolder, unggah seluruh struktur folder tanpa memindahkan file satu per satu.

## Pemeriksaan Chrome DevTools

1. Buka DevTools → **Application** → **Manifest**. Pastikan nama `Prompt PWA`, mode `standalone`, dan ketiga ikon terbaca.
2. Buka **Application** → **Service Workers**. Pastikan `sw.js` terdaftar dan statusnya activated.
3. Buka **Application** → **Cache Storage**. Pastikan app shell berisi file lokal yang ada di proyek.
4. Uji offline: pada DevTools → **Network**, pilih **Offline**, lalu muat ulang halaman. Halaman utama yang sudah tersimpan atau `offline.html` harus tampil.
5. Untuk menguji install, gunakan Chrome yang memenuhi kriteria instalasi PWA dan belum memasang aplikasi. Event `beforeinstallprompt` ditentukan browser; halaman tidak dapat memaksanya muncul.
6. Saat notifikasi tampil, pastikan pangkal garis di sisi kiri tetap, sementara ujung kanan menyusut ke kiri. Biarkan tanpa interaksi untuk menguji auto-dismiss, lalu ulangi dengan swipe ke empat arah.
7. Periksa lebar 320px dan desktop melalui Device Toolbar.

## Perilaku install

- Notifikasi hanya dibuat satu kali per pemuatan halaman.
- Chrome menampilkan notifikasi jika `beforeinstallprompt` benar-benar diterima.
- Safari pada iPhone/iPad menampilkan petunjuk manual satu baris tanpa tombol.
- Aplikasi yang sudah berjalan dalam mode standalone tidak menampilkan notifikasi.
- Notifikasi ditutup otomatis setelah countdown 2.000 ms dimulai setelah animasi masuk selesai.
- Swipe empat arah menutup notifikasi lebih awal.
- Tidak ada tombol install permanen, penyimpanan status dismiss, toast install, atau antarmuka pembaruan.

## Catatan pengujian

Pemeriksaan statis dilakukan terhadap JSON manifest, sintaks JavaScript, path aset app shell, ukuran ikon, dan elemen install lama. Pengujian visual interaktif pada Chrome perangkat nyata tetap perlu dilakukan sesuai langkah DevTools di atas.
