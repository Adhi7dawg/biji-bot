# BijiBot

BijiBot adalah bot WhatsApp multi-device berbasis Baileys. Bot menangani perintah grup dan media dengan prefix `biji`, serta menggunakan `ffmpeg` dan `yt-dlp` untuk fitur media. Proyek ini tidak menggunakan OpenAI.

## Fitur

- Menu perintah dan utilitas terjemahan.
- Pencarian metadata album melalui MusicBrainz.
- Pemendekan URL HTTP/HTTPS melalui layanan TinyURL.
- Konversi file teks, DOCX, PDF, dan gambar ke Markdown melalui handler terpisah.
- Konversi dokumen ke PDF secara lokal menggunakan LibreOffice.
- Moderasi tautan grup (aktif secara default) dan perintah admin grup: buka/tutup grup, ubah nama/deskripsi, tag anggota, kelola anggota, serta atur anti-link.
- Konversi gambar/video menjadi stiker dan stiker menjadi gambar/video.
- Pembuatan sertifikat SVG.
- Pencarian YouTube dan pengunduhan audio/video menggunakan `yt-dlp`.
- Perintah pencarian web, gambar, dan ringtone sudah dikenali, tetapi providernya masih berupa placeholder dan perlu diimplementasikan.
- Spotify dan Joox hanya menampilkan informasi bahwa unduhan langsung tidak didukung; gunakan perintah `play` untuk mencari audio.

## Struktur proyek

```text
.
├── commands/
│   ├── admin.js       # Perintah admin grup dan anti-link
│   ├── media.js       # Perutean perintah media/utilitas
│   └── menu.js        # Teks menu bot
├── lib/
│   ├── media.js       # Ekstraksi pesan dan konversi media via ffmpeg
│   └── providers.js   # Terjemahan dan provider yt-dlp
├── config.js          # Konfigurasi dan pemuatan dotenv
├── index.js           # Entry point, koneksi Baileys, dan perutean pesan
├── package.json       # Dependensi dan skrip npm
└── README.md
```

Pengaturan anti-link per grup disimpan di memori proses, sehingga kembali ke nilai default saat bot dimulai ulang.

## Prasyarat

- Node.js dan npm. Versi minimum belum ditetapkan di `package.json` (**[uncertain]**).
- `ffmpeg` untuk konversi media.
- `yt-dlp` untuk pencarian/pengunduhan YouTube dan media yang didukungnya.
- `pandoc` untuk DOCX ke Markdown (wajib hanya untuk `biji docxmd`).
- `pdftotext` dari Poppler untuk ekstraksi teks PDF (opsional, hanya untuk `biji pdfmd`).
- `tesseract` untuk OCR gambar (opsional, hanya untuk `biji imgmd`).
- LibreOffice untuk konversi dokumen ke PDF.
- Akses internet dan akun WhatsApp untuk menautkan bot.

Pastikan executable fitur yang ingin dipakai tersedia di `PATH`. Konverter Markdown
tidak memeriksa dependency saat startup; dependency yang hilang hanya menggagalkan
perintah terkait. Tidak ada dependency MarkItDown.

Dependensi npm yang tercantum di `package.json` meliputi Baileys untuk koneksi WhatsApp, `@hapi/boom` untuk kode disconnect, `pino` untuk logger, `qrcode-terminal` untuk menampilkan QR, dan `dotenv` untuk memuat konfigurasi lingkungan.

## Instalasi dan menjalankan

1. Instal dependensi:

   ```sh
   npm install
   ```

2. Atur konfigurasi yang diperlukan melalui environment atau file `.env` lokal. Nama variabel yang dibaca proyek tercantum di bawah.
3. Jalankan bot:

   ```sh
   npm start
   ```

Saat belum tertaut, bot menampilkan QR untuk dipindai. Jika mode pairing dikonfigurasi, bot meminta kode pairing. Data sesi disimpan di direktori yang ditentukan konfigurasi dan direktori `sessions/` diabaikan oleh Git.

## Konfigurasi lingkungan

`config.js` memuat `.env` melalui `dotenv/config` dan membaca variabel berikut:

| Nama | Keterangan |
| --- | --- |
| `OWNER_NUMBER` | Disalin ke konfigurasi bot, tetapi belum digunakan di modul lain saat ini. |
| `SESSION_DIR` | Direktori penyimpanan sesi Baileys. |
| `BOT_PHONE` | Nomor untuk meminta kode pairing; tanpa nilai ini bot menampilkan QR. |
| `STICKER_PACK` | Dibaca ke konfigurasi, tetapi belum digunakan oleh alur pembuatan stiker saat ini. |
| `STICKER_AUTHOR` | Dibaca ke konfigurasi, tetapi belum digunakan oleh alur pembuatan stiker saat ini. |
| `TRANSLATE_ENDPOINT` | Endpoint yang dipakai perintah terjemahan; dapat diatur untuk endpoint lain. |
| `LIBREOFFICE_PATH` | Lokasi executable LibreOffice; default `soffice` (harus tersedia di `PATH`). |
| `PANDOC_PATH` | Lokasi executable Pandoc; default `pandoc` dari `PATH`. |
| `PDFTOTEXT_PATH` | Lokasi executable Poppler `pdftotext`; default `pdftotext` dari `PATH`. |
| `TESSERACT_PATH` | Lokasi executable Tesseract; default `tesseract` dari `PATH`. |

## Perintah

Prefix yang diperiksa oleh bot adalah `biji`. Contoh: `biji menu`.

- Menu: `biji menu` atau `biji help`.
- Grup: `biji open`, `biji close`, `biji setname`, `biji setdesc`, `biji tagall`, `biji add`, `biji kick`, `biji promote`, `biji demote`, `biji antilink`.
- Media: `biji sticker`/`biji s`, `biji toimg`, `biji tovideo`.
- Utilitas: `biji tr <kode_bahasa> <teks>`, `biji album <judul> [artis]`, `biji cert <Nama> | <Judul/Event>`, `biji short <url>`.
- Markdown: reply file `.txt` dengan `biji txtmd`, `.docx` dengan `biji docxmd`, `.pdf` dengan `biji pdfmd`, atau gambar `.png`, `.jpg`, `.jpeg`, `.webp` dengan `biji imgmd`. `biji md` memilih handler dari ekstensi file.
- PDF: kirim atau reply dokumen lalu gunakan `biji topdf` (alias `biji filetopdf`). Perintah ini memakai LibreOffice lokal dan menerima file hingga 45 MB.
- YouTube/media: `biji yts <kata kunci>`, `biji play <judul lagu>`, serta `biji ytmp3`, `biji ytmp4`, `biji tiktok`, `biji ig`, `biji fb`, `biji twitter`/`biji x`, dan `biji soundcloud` dengan URL.
- Placeholder pencarian: `biji web`, `biji img`, dan `biji ringtone` belum memiliki implementasi provider.

### Pemendekan URL

Gunakan `biji short <url>` untuk membuat tautan pendek melalui TinyURL. URL harus berupa alamat HTTP atau HTTPS yang valid. Perintah mengirimkan hasil tautan pendek ke percakapan WhatsApp; jika URL tidak valid atau layanan TinyURL tidak dapat dijangkau, bot akan mengirim pesan error.

Perintah admin hanya bekerja di grup, dan memerlukan pengirim serta bot sebagai admin grup.

### Konversi ke Markdown

Reply/kirim attachment lalu jalankan perintah yang sesuai. `biji txtmd` membaca teks UTF-8 langsung tanpa executable eksternal. `biji docxmd` memakai Pandoc; bila Pandoc tidak tersedia, bot mengirim error khusus dan tetap berjalan. `biji pdfmd` memakai `pdftotext` dari Poppler untuk PDF yang berisi teks; PDF hasil scan memerlukan OCR terpisah. `biji imgmd` memakai Tesseract OCR untuk PNG/JPG/JPEG/WebP. Hasil dikirim sebagai file `.md`. `biji md` merutekan otomatis berdasarkan ekstensi yang sama. Konversi URL dan ekstensi lain belum didukung.

Contoh instalasi desktop: instal Pandoc, Poppler (untuk `pdftotext`), dan Tesseract hanya jika fitur tersebut diperlukan, lalu pastikan executable ada di `PATH`. Untuk lokasi khusus, set `PANDOC_PATH`, `PDFTOTEXT_PATH`, atau `TESSERACT_PATH` di `.env` ke executable masing-masing. Restart bot setelah mengubah `.env`.

Di Termux, pasang tool yang tersedia melalui repository/package manager Termux, lalu pastikan executable bisa dijalankan dari sesi yang sama dengan Node.js. Ketersediaan nama/paket dapat berbeda menurut versi dan repository perangkat; belum diverifikasi pada perangkat Android. Bila file yang dikirim tidak memuat ekstensi atau hasil OCR/PDF kosong, kirim ulang file dengan nama ekstensi yang sesuai atau gunakan file dengan teks yang dapat diekstrak.

### Konversi file ke PDF

Instal LibreOffice di mesin yang menjalankan bot. Pastikan `soffice` tersedia di `PATH`, atau atur lokasi executable di `.env`, misalnya:

```env
LIBREOFFICE_PATH="C:\Program Files\LibreOffice\program\soffice.exe"
```

Kirim atau reply dokumen/gambar yang didukung LibreOffice lalu ketik `biji topdf`; hasil PDF dikirim kembali ke chat. Tidak perlu Docker atau server terpisah.

## Build dan pengujian

`package.json` hanya mendefinisikan skrip `start`. Skrip build dan test tidak didefinisikan.
