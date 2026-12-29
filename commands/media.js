import {
  buildCertificateSvg,
  buildStatusVideo916,
  downloadMediaFromMsg,
  stickerToImage,
  stickerToVideo,
  toStickerWebp
} from '../lib/media.js';
import {
  convertFileToPdf,
  providers,
  searchAlbumMusicBrainz,
  shortenUrl,
  translateText
} from '../lib/providers.js';
import { markdownHandlerFor } from '../lib/markdown.js';

const DOWNLOAD_PLATFORMS = new Set([
  'tiktok', 'ytmp4', 'ytmp3', 'ig', 'instagram',
  'fb', 'facebook', 'twitter', 'x', 'spotify', 'joox', 'soundcloud'
]);

export async function handleMediaCommand({ sock, msg, from, command, args, text }) {
  switch (command) {
    case 'sticker':
    case 's': {
      const media = await downloadMediaFromMsg(msg);
      if (!media || !['image', 'video', 'gif'].includes(media.type)) {
        return sock.sendMessage(from, { text: 'Kirim atau reply gambar/video/GIF dengan .sticker' }, { quoted: msg });
      }
      const webp = await toStickerWebp(media.buffer, media.type);
      await sock.sendMessage(from, { sticker: webp }, { quoted: msg });
      break;
    }

    case 'toimg': {
      const media = await downloadMediaFromMsg(msg, 'sticker');
      if (!media) {
        return sock.sendMessage(from, { text: 'Reply stiker dengan .toimg' }, { quoted: msg });
      }
      const png = await stickerToImage(media.buffer);
      await sock.sendMessage(from, { image: png, caption: 'Sticker -> Image😂' }, { quoted: msg });
      break;
    }

    case 'tovideo': {
      const media = await downloadMediaFromMsg(msg, 'sticker');
      if (!media) {
        return sock.sendMessage(from, { text: 'Reply stiker dengan .tovideo😛' }, { quoted: msg });
      }
      const mp4 = await stickerToVideo(media.buffer);
      await sock.sendMessage(from, { video: mp4, caption: 'Sticker -> Video😹' }, { quoted: msg });
      break;
    }

    case 'translate':
    case 'tr': {
      const [targetLang, ...rest] = args;
      const phrase = rest.join(' ');
      if (!targetLang || !phrase) {
        return sock.sendMessage(from, { text: 'Format: .tr <kode_bahasa> <teks>' }, { quoted: msg });
      }
      const out = await translateText(targetLang, phrase);
      await sock.sendMessage(from, { text: out }, { quoted: msg });
      break;
    }

    case 'album': {
      if (!text) {
        return sock.sendMessage(from, { text: 'Format: biji album <judul> [artis]' }, { quoted: msg });
      }
      const info = await searchAlbumMusicBrainz(text);
      if (!info) {
        return sock.sendMessage(from, { text: 'Album tidak ditemukan di MusicBrainz.' }, { quoted: msg });
      }

      const lines = [
        `*${info.title}* — ${info.artist}`,
        `Tipe: ${info.type}`,
        `Rilis awal: ${info.firstReleaseDate}`,
        info.trackCount ? `Jumlah track: ${info.trackCount}` : null,
        `Info: ${info.url}`
      ].filter(Boolean);
      await sock.sendMessage(from, { text: lines.join('\n') }, { quoted: msg });
      break;
    }

    case 'md':
    case 'txtmd':
    case 'docxmd':
    case 'pdfmd':
    case 'imgmd': {
      try {
        const media = await downloadMediaFromMsg(msg);
        if (!media || !['document', 'image'].includes(media.type)) {
          return sock.sendMessage(from, {
            text: 'Reply atau kirim file .txt, .docx, .pdf, .png, .jpg, .jpeg, atau .webp lalu ketik perintah konversi.'
          }, { quoted: msg });
        }
        const imageExt = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' }[media.mimetype];
        const fileName = media.fileName || (imageExt ? `image${imageExt}` : 'document');
        const extension = fileName.split('.').pop().toLowerCase();
        const expected = { txtmd: 'txt', docxmd: 'docx', pdfmd: 'pdf', imgmd: ['png', 'jpg', 'jpeg', 'webp'] }[command];
        if (expected && !(Array.isArray(expected) ? expected.includes(extension) : extension === expected)) {
          return sock.sendMessage(from, { text: `File tidak cocok untuk biji ${command}. Ekstensi terdeteksi: .${extension}.` }, { quoted: msg });
        }
        const handler = markdownHandlerFor(fileName);
        if (!handler) {
          return sock.sendMessage(from, { text: `Ekstensi .${extension} belum didukung. Gunakan .txt, .docx, .pdf, .png, .jpg, .jpeg, atau .webp.` }, { quoted: msg });
        }
        await sock.sendMessage(from, { text: 'Mengonversi file ke Markdown...' }, { quoted: msg });
        const mdText = await handler(media.buffer, fileName);
        if (!mdText) {
          return sock.sendMessage(from, { text: 'Tidak ada teks yang dapat diekstrak dari file.' }, { quoted: msg });
        }
        const stem = fileName.replace(/\.[^.]+$/, '').replace(/[^\w.-]/g, '_') || 'converted';
        await sock.sendMessage(from, {
          document: Buffer.from(mdText, 'utf8'), mimetype: 'text/markdown', fileName: `${stem}.md`
        }, { quoted: msg });
      } catch (error) {
        console.error(`[BijiBot] Markdown conversion failed (${command}):`, error);
        await sock.sendMessage(from, { text: `Konversi Markdown gagal: ${error.message || 'kesalahan tidak diketahui'}` }, { quoted: msg });
      }
      break;
    }

    case 'topdf':
    case 'filetopdf': {
      const media = await downloadMediaFromMsg(msg);
      if (!media || !['document', 'image'].includes(media.type)) {
        return sock.sendMessage(from, {
          text: 'Kirim atau reply dokumen/gambar yang didukung LibreOffice lalu ketik *biji topdf*. Contoh: DOCX, XLSX, PPTX, TXT, HTML, atau CSV.'
        }, { quoted: msg });
      }
      await sock.sendMessage(from, { text: 'Mengonversi file ke PDF...' }, { quoted: msg });
      const extensionByMime = {
        'application/pdf': '.pdf',
        'application/msword': '.doc',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
        'application/vnd.ms-excel': '.xls',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
        'application/vnd.ms-powerpoint': '.ppt',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
        'application/vnd.oasis.opendocument.text': '.odt',
        'application/vnd.oasis.opendocument.spreadsheet': '.ods',
        'application/vnd.oasis.opendocument.presentation': '.odp',
        'text/plain': '.txt',
        'text/html': '.html',
        'text/csv': '.csv',
        'application/rtf': '.rtf'
      };
      const imageExtension = media.type === 'image'
        ? ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' }[media.mimetype] || '.jpg')
        : '';
      const fallbackName = media.type === 'image'
        ? `image${imageExtension}`
        : `document${extensionByMime[media.mimetype] || ''}`;
      const inputName = media.fileName || fallbackName;
      const pdf = await convertFileToPdf(media.buffer, inputName);
      const stem = inputName.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '_');
      await sock.sendMessage(from, {
        document: pdf,
        mimetype: 'application/pdf',
        fileName: `${stem || 'document'}.pdf`
      }, { quoted: msg });
      break;
    }

    case 'cert':
    case 'certificate': {
      if (!text) return sock.sendMessage(from, { text: 'Format: .cert <Nama> | <Judul/Event>' }, { quoted: msg });
      const [name, course] = text.split('|').map((s) => s.trim());
      const svg = buildCertificateSvg(name || 'Recipient', course || 'BijiBot Community Award');
      await sock.sendMessage(
        from,
        { document: svg, mimetype: 'image/svg+xml', fileName: `${name || 'certificate'}.svg` },
        { quoted: msg }
      );
      break;
    }

    case 'short':
    case 'shorten': {
      const url = (args[0] || '').trim();
      if (!url) {
        return sock.sendMessage(from, { text: 'Format: biji short <url>' }, { quoted: msg });
      }
      const shortUrl = await shortenUrl(url);
      await sock.sendMessage(from, { text: `Short link:\n${shortUrl}` }, { quoted: msg });
      break;
    }

    case 'yts': {
      if (!text) return sock.sendMessage(from, { text: 'Format: .yts <kata kunci>' }, { quoted: msg });
      const results = await providers.searchYouTube(text, 5);
      if (!results.length) {
        return sock.sendMessage(from, { text: 'Tidak ada hasil ditemukan.' }, { quoted: msg });
      }
      const list = results
        .map((r, i) => `${i + 1}. *${r.title}*\n   ${r.channel} (${r.duration})\n   ${r.url}`)
        .join('\n\n');
      await sock.sendMessage(from, { text: list }, { quoted: msg });
      break;
    }

    case 'play': {
      if (!text) return sock.sendMessage(from, { text: 'Format: .play <judul lagu>' }, { quoted: msg });
      await sock.sendMessage(from, { text: 'Mencari & mengunduh audio...' }, { quoted: msg });
      const media = await providers.downloadMedia('play', text, { mode: 'audio' });
      await sock.sendMessage(
        from,
        { audio: media.buffer, mimetype: media.mimetype, fileName: media.fileName },
        { quoted: msg }
      );
      break;
    }

    case 'statusvid': {
      const media = await downloadMediaFromMsg(msg);
      if (!media || !['image', 'video'].includes(media.type)) {
        return sock.sendMessage(from, { text: 'Reply gambar/video lalu ketik biji statusvid [judul audio]' }, { quoted: msg });
      }
      let audioBuf = null;
      if (text) {
        const dl = await providers.downloadMedia('play', text, { mode: 'audio' });
        audioBuf = dl.buffer;
      }
      const mp4 = await buildStatusVideo916(media.buffer, media.type, audioBuf, 5);
      await sock.sendMessage(from, { video: mp4, caption: 'Siap upload ke Status WA (9:16)' }, { quoted: msg });
      break;
    }

    case 'sfx': {
      if (!text) return sock.sendMessage(from, { text: 'Format: biji sfx <nama sound effect>' }, { quoted: msg });
      const res = await providers.searchSoundEffect(text);
      await sock.sendMessage(from, { text: JSON.stringify(res, null, 2) }, { quoted: msg });
      break;
    }

    case 'google':
    case 'web': {
      if (!text) return sock.sendMessage(from, { text: 'Format: .web <query>' }, { quoted: msg });
      const res = await providers.searchWeb(text);
      await sock.sendMessage(from, { text: JSON.stringify(res, null, 2) }, { quoted: msg });
      break;
    }

    case 'gimage':
    case 'img': {
      if (!text) return sock.sendMessage(from, { text: 'Format: .img <query>' }, { quoted: msg });
      const res = await providers.searchImages(text);
      await sock.sendMessage(from, { text: JSON.stringify(res, null, 2) }, { quoted: msg });
      break;
    }

    case 'ringtone': {
      if (!text) return sock.sendMessage(from, { text: 'Format: .ringtone <query>' }, { quoted: msg });
      const res = await providers.searchRingtone(text);
      await sock.sendMessage(from, { text: JSON.stringify(res, null, 2) }, { quoted: msg });
      break;
    }

    default: {
      if (DOWNLOAD_PLATFORMS.has(command)) {
        if (!text) return sock.sendMessage(from, { text: `Format: .${command} <url>` }, { quoted: msg });
        if (command === 'spotify' || command === 'joox') {
          return sock.sendMessage(
            from,
            { text: `${command} dilindungi DRM/auth, tidak didukung langsung oleh yt-dlp. Coba .play <judul lagu>.` },
            { quoted: msg }
          );
        }
        await sock.sendMessage(from, { text: `Mengunduh dari ${command}...` }, { quoted: msg });
        const media = await providers.downloadMedia(command, text);
        if (media.kind === 'audio') {
          await sock.sendMessage(
            from,
            { audio: media.buffer, mimetype: media.mimetype, fileName: media.fileName },
            { quoted: msg }
          );
        } else {
          await sock.sendMessage(
            from,
            { video: media.buffer, mimetype: media.mimetype, caption: `Selesai (${command})` },
            { quoted: msg }
          );
        }
      }
    }
  }
}
