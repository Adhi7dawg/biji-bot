import { config } from '../config.js';

export function buildMenuText() {
  const p = config.prefix;
  return [
    `*${config.botName} MENU*`,
    `Prefix: \`${p}\``,
    '',
    '*Admin Grup* (Khusus Admin & Bot Admin)',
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
    '*Stiker & Konversi Media* (Lokal via ffmpeg)',
    `• ${p}sticker / ${p}s (reply/kirim gambar/video)`,
    `• ${p}toimg (reply stiker)`,
    `• ${p}tovideo (reply stiker)`,
    '',
    '*Utilitas*',
    `• ${p}tr <kode_bahasa> <teks>`,
    `• ${p}cert <Nama> | <Judul/Event>`,
    `• ${p}short <url>`,
    '',
    '*YouTube & Downloader* (yt-dlp)',
    `• ${p}yts <kata kunci>`,
    `• ${p}play <judul lagu>`,
    `• ${p}ytmp3 <url> | ${p}ytmp4 <url>`,
    `• ${p}tiktok <url> | ${p}ig <url> | ${p}fb <url>`,
    `• ${p}twitter <url> / ${p}x <url> | ${p}soundcloud <url>`,
    `• ${p}spotify / ${p}joox (info saja, pakai ${p}play)`,
    '',
    '*Search Lainnya* (Perlu API)',
    `• ${p}web <query> | ${p}img <query> | ${p}ringtone <query>`
  ].join('\n');
}

export async function handleMenuCommand({ sock, msg, from }) {
  await sock.sendMessage(from, { text: buildMenuText() }, { quoted: msg });
}