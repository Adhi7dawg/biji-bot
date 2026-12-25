import {
  buildCertificateSvg,
  downloadMediaFromMsg,
  stickerToImage,
  stickerToVideo,
  toStickerWebp
} from '../lib/media.js';
import {
  fetchLyricsLrclib,
  providers,
  searchAlbumMusicBrainz,
  shortenUrl,
  translateText
} from '../lib/providers.js';

const DOWNLOAD_PLATFORMS = new Set([
  'tiktok', 'ytmp4', 'ytmp3', 'ig', 'instagram',
  'fb', 'facebook', 'twitter', 'x', 'spotify', 'joox', 'soundcloud'
]);

export async function handleMediaCommand({ sock, msg, from, command, args, text }) {
  switch (command) {
    case 'sticker':
    case 's': {
      const media = await downloadMediaFromMsg(msg);
      if (!media || !['image', 'video'].includes(media.type)) {
        return sock.sendMessage(from, { text: 'Kirim atau reply gambar/video dengan .sticker' }, { quoted: msg });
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

    case 'lyrics':
    case 'lyric':
    case 'lirik': {
      if (!text) {
        return sock.sendMessage(from, { text: 'Format: biji lyric <judul - artis>' }, { quoted: msg });
      }
      const lrc = await fetchLyricsLrclib(text);
      if (!lrc || !lrc.plainLyrics) {
        return sock.sendMessage(
          from,
          { text: 'Lirik tidak ditemukan. Coba cari lirik berlisensi lewat Google.' },
          { quoted: msg }
        );
      }

      const snippet = lrc.plainLyrics.split('\n').slice(0, 4).join('\n');
      await sock.sendMessage(
        from,
        {
          text: `*${lrc.trackName}* — ${lrc.artistName}\nAlbum: ${lrc.albumName}\n\n${snippet}\n\nCari lirik lengkap di Google.`
        },
        { quoted: msg }
      );
      break;
    }

    case 'playandlyric': {
      if (!text) {
        return sock.sendMessage(from, { text: 'Format: biji playandlyric <judul - artis>' }, { quoted: msg });
      }
      await sock.sendMessage(from, { text: 'Mengambil audio & info lirik...' }, { quoted: msg });

      const [audioRes, lyricRes] = await Promise.allSettled([
        providers.downloadMedia('play', text, { mode: 'audio' }),
        fetchLyricsLrclib(text)
      ]);

      if (audioRes.status === 'fulfilled') {
        const media = audioRes.value;
        await sock.sendMessage(
          from,
          { audio: media.buffer, mimetype: media.mimetype, fileName: media.fileName },
          { quoted: msg }
        );
      } else {
        const reason = audioRes.reason instanceof Error
          ? audioRes.reason.message
          : String(audioRes.reason);
        await sock.sendMessage(from, { text: `Audio gagal: ${reason}` }, { quoted: msg });
      }

      if (lyricRes.status === 'fulfilled' && lyricRes.value?.plainLyrics) {
        const lrc = lyricRes.value;
        const snippet = lrc.plainLyrics.split('\n').slice(0, 4).join('\n');
        await sock.sendMessage(
          from,
          { text: `Info lirik *${lrc.trackName}* (${lrc.artistName}):\n${snippet}\nCari lengkapnya di Google.` },
          { quoted: msg }
        );
      } else if (lyricRes.status === 'rejected') {
        const reason = lyricRes.reason instanceof Error
          ? lyricRes.reason.message
          : String(lyricRes.reason);
        await sock.sendMessage(from, { text: `Lirik gagal diambil: ${reason}` }, { quoted: msg });
      } else {
        await sock.sendMessage(from, { text: 'Lirik tidak ditemukan.' }, { quoted: msg });
      }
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