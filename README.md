# BijiBot

BijiBot adalah bot WhatsApp multi-device berbasis Baileys. Bot menangani perintah grup dan media dengan prefix `biji`, serta menggunakan `ffmpeg` dan `yt-dlp` untuk fitur media. Proyek ini tidak menggunakan OpenAI.

## Fitur

- Menu perintah dan utilitas terjemahan.
- Pencarian metadata album melalui MusicBrainz.
- Pemendekan URL HTTP/HTTPS melalui layanan TinyURL.
- Konversi dokumen atau halaman web ke Markdown menggunakan `markitdown`.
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
- `markitdown` CLI untuk konversi dokumen dan URL ke Markdown.
- LibreOffice untuk konversi dokumen ke PDF.
- Akses internet dan akun WhatsApp untuk menautkan bot.

Pastikan `ffmpeg`, `yt-dlp`, `markitdown`, dan `soffice` dapat dijalankan dari `PATH`.
Instal MarkItDown dengan `pip install markitdown` jika belum tersedia.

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

## Perintah

Prefix yang diperiksa oleh bot adalah `biji`. Contoh: `biji menu`.

- Menu: `biji menu` atau `biji help`.
- Grup: `biji open`, `biji close`, `biji setname`, `biji setdesc`, `biji tagall`, `biji add`, `biji kick`, `biji promote`, `biji demote`, `biji antilink`.
- Media: `biji sticker`/`biji s`, `biji toimg`, `biji tovideo`.
- Utilitas: `biji tr <kode_bahasa> <teks>`, `biji album <judul> [artis]`, `biji cert <Nama> | <Judul/Event>`, `biji short <url>`, `biji md <url>` atau reply dokumen dengan `biji md`.
- PDF: kirim atau reply dokumen lalu gunakan `biji topdf` (alias `biji filetopdf`). Perintah ini memakai LibreOffice lokal dan menerima file hingga 45 MB.
- YouTube/media: `biji yts <kata kunci>`, `biji play <judul lagu>`, serta `biji ytmp3`, `biji ytmp4`, `biji tiktok`, `biji ig`, `biji fb`, `biji twitter`/`biji x`, dan `biji soundcloud` dengan URL.
- Placeholder pencarian: `biji web`, `biji img`, dan `biji ringtone` belum memiliki implementasi provider.

### Pemendekan URL

Gunakan `biji short <url>` untuk membuat tautan pendek melalui TinyURL. URL harus berupa alamat HTTP atau HTTPS yang valid. Perintah mengirimkan hasil tautan pendek ke percakapan WhatsApp; jika URL tidak valid atau layanan TinyURL tidak dapat dijangkau, bot akan mengirim pesan error.

Perintah admin hanya bekerja di grup, dan memerlukan pengirim serta bot sebagai admin grup.

### Konversi ke Markdown

Gunakan `biji md <url>` untuk mengonversi halaman atau dokumen dari URL HTTP/HTTPS. Untuk dokumen WhatsApp, reply pesannya dengan `biji md`. Alias perintahnya adalah `biji markitdown`. Hasil dikirim sebagai file `converted.md`; MarkItDown harus sudah terpasang dan tersedia di `PATH`.

### Konversi file ke PDF

Instal LibreOffice di mesin yang menjalankan bot. Pastikan `soffice` tersedia di `PATH`, atau atur lokasi executable di `.env`, misalnya:

```env
LIBREOFFICE_PATH="C:\Program Files\LibreOffice\program\soffice.exe"
```

Kirim atau reply dokumen/gambar yang didukung LibreOffice lalu ketik `biji topdf`; hasil PDF dikirim kembali ke chat. Tidak perlu Docker atau server terpisah.

## Build dan pengujian

`package.json` hanya mendefinisikan skrip `start`. Skrip build dan test tidak didefinisikan.
