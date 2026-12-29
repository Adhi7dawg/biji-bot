import { readFile } from 'node:fs/promises';
import { config } from '../config.js';

export function buildMenuText() {
  const p = config.prefix;
  return [
    `*BIJI BOT😹*`,
    `*${config.botName} MENU ya gaes ya😹*`,
    `Prefix: \`${p}\``,
    'bot rada ga beres itu mas, buang aja😂',
    '',
    '*Admin Grup* (Khusus Admin & Bot Admin loh ya😹😹)',
    `• ${p}open / ${p}groupopen`,
    `• ${p}close / ${p}groupclose`,
    `• ${p}setname <nama> / ${p}subject <nama>`,
    `• ${p}setdesc <teks> / ${p}desc <teks>`,
    `• ${p}tagall <pesan> / ${p}hidetag <pesan>`,
    `• ${p}add <nomor>`,
    `• ${p}kick <@user/nomor> / ${p}remove`,
    `• ${p}promote <@user>`,
    `• ${p}demote <@user>`,
    `• ${p}antilink on|off`,
    '',
    '*Stiker & Konversi Media* kalo bikin stiker yang beres ya mas😂',
    `• ${p}sticker / ${p}s (reply/kirim gambar/video/GIF)`,
    `• ${p}toimg (reply stiker)`,
    `• ${p}tovideo (reply stiker)`,
    `• ${p}statusvid [judul audio] (reply gambar/video; video Status 9:16)`,
    `• ${p}sfx <nama efek> (provider perlu dipasang)`,
    '',
    '*Utilitas*',
    `• ${p}tr <kode_bahasa> <teks>`,
    `• ${p}album <judul> [artis]`,
    `• ${p}cert <Nama> | <Judul/Event>`,
    `• ${p}short <url>`,
    '',
    `*PDF*`,
    `• ${p}topdf (kirim atau reply dokumen untuk dijadikan PDF)`,
    '',
    '*MARKDOWN*',
    `• ${p} txtmd (reply file .txt)`,
    `• ${p} docxmd (reply file .docx; Pandoc)`,
    `• ${p} pdfmd (reply file .pdf; pdftotext)`,
    `• ${p} imgmd (reply gambar; Tesseract OCR)`,
    `• ${p} md (router otomatis berdasarkan ekstensi)`,
    '',
    '*YouTube & Downloader* ',
    `• ${p}yts <kata kunci>`,
    `• ${p}play <judul lagu>`,
    `• ${p}ytmp3 <url> | ${p}ytmp4 <url>`,
    `• ${p}tiktok <url> | ${p}ig <url> | ${p}fb <url>`,
    `• ${p}twitter <url> / ${p}x <url> | ${p}soundcloud <url>`,
    `• ${p}spotify / ${p}joox (info saja, pakai ${p}play)`,
    '',
    '*Search Lainnya* (Perlu API)',
    `• ${p}web <query> | ${p}img <query> | ${p}ringtone <query>`,
    '',
    `kode BijiBot ini : https://github.com/Adhi7dawg/biji-bot`
  ].join('\n');
}

export async function handleMenuCommand({ sock, msg, from }) {
  const image = await readFile(new URL('../immo.jpeg', import.meta.url));
  await sock.sendMessage(from, { image, caption: buildMenuText() }, { quoted: msg });
}
