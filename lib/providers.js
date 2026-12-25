import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { config } from '../config.js';

const execFileAsync = promisify(execFile);

const MAX_BUFFER = 10 * 1024 * 1024; // 10 MB untuk stdout metadata JSON
const MAX_FILE_BYTES = 45 * 1024 * 1024; // Batas aman kirim media WA (~45 MB)

export async function translateText(targetLang, text) {
  const url =
    `${config.translateEndpoint}?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}` +
    `&dt=t&q=${encodeURIComponent(text)}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Translate request failed (${res.status})`);
  }

  const data = await res.json();
  if (Array.isArray(data?.[0])) {
    return data[0].map((part) => part?.[0] || '').join('').trim();
  }
  if (typeof data?.translatedText === 'string') {
    return data.translatedText.trim();
  }
  throw new Error('Format respons translate tidak dikenali.');
}

export async function shortenUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('URL tidak valid. Sertakan http:// atau https://');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Hanya URL http/https yang didukung.');
  }

  const apiUrl = `https://tinyurl.com/api-create.php?url=${encodeURIComponent(parsed.toString())}`;
  const res = await fetch(apiUrl);
  if (!res.ok) {
    throw new Error(`Shortener gagal (${res.status})`);
  }
  return (await res.text()).trim();
}

const MB_HEADERS = {
  'User-Agent': 'BijiBot/1.1 (local-whatsapp-bot)',
  Accept: 'application/json'
};

let musicBrainzQueue = Promise.resolve();
let lastMusicBrainzRequestAt = 0;

async function fetchMusicBrainz(url) {
  const request = musicBrainzQueue.then(async () => {
    const wait = Math.max(0, 1000 - (Date.now() - lastMusicBrainzRequestAt));
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    lastMusicBrainzRequestAt = Date.now();
    return fetch(url, { headers: MB_HEADERS });
  });
  musicBrainzQueue = request.then(() => undefined, () => undefined);
  return request;
}

export async function searchAlbumMusicBrainz(query) {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) throw new Error('Masukkan judul album yang ingin dicari.');

  const url = `https://musicbrainz.org/ws/2/release-group/?query=${encodeURIComponent(normalizedQuery)}&fmt=json&limit=1`;
  const res = await fetchMusicBrainz(url);
  if (!res.ok) throw new Error(`MusicBrainz gagal (${res.status})`);

  const data = await res.json();
  const rg = data['release-groups']?.[0];
  if (!rg) return null;

  const artist = (rg['artist-credit'] || [])
    .map((credit) => `${credit.name || credit.artist?.name || ''}${credit.joinphrase || ''}`)
    .join('')
    .trim();

  let trackCount = null;
  const firstReleaseId = rg.releases?.[0]?.id;
  if (firstReleaseId) {
    const releaseUrl = `https://musicbrainz.org/ws/2/release/${encodeURIComponent(firstReleaseId)}?inc=recordings&fmt=json`;
    const releaseResponse = await fetchMusicBrainz(releaseUrl);
    if (!releaseResponse.ok) {
      throw new Error(`MusicBrainz gagal (${releaseResponse.status})`);
    }
    const release = await releaseResponse.json();
    const count = (release.media || []).reduce(
      (sum, medium) => sum + (Number(medium['track-count']) || 0),
      0
    );
    trackCount = count || null;
  }

  return {
    title: rg.title,
    artist: artist || 'Unknown Artist',
    type: rg['primary-type'] || 'Album',
    firstReleaseDate: rg['first-release-date'] || '-',
    trackCount,
    mbid: rg.id,
    url: `https://musicbrainz.org/release-group/${rg.id}`
  };
}

export async function fetchLyricsLrclib(query) {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) throw new Error('Masukkan judul lagu yang ingin dicari.');

  const parts = normalizedQuery.split(/\s*-\s*/);
  const trackName = (parts[0] || normalizedQuery).trim();
  const artistName = (parts[1] || '').trim();

  const params = new URLSearchParams({ track_name: trackName });
  if (artistName) params.set('artist_name', artistName);

  const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Lirik API gagal (${res.status})`);

  const data = await res.json();
  return {
    trackName: data.trackName || trackName,
    artistName: data.artistName || artistName || 'Unknown',
    albumName: data.albumName || '-',
    plainLyrics: data.plainLyrics || ''
  };
}

async function runYtDlp(args) {
  const { stdout } = await execFileAsync('yt-dlp', args, {
    maxBuffer: MAX_BUFFER,
    timeout: 120_000 // timeout 2 menit agar laptop tidak hang
  });
  return stdout;
}

async function findOutputFile(dir) {
  const files = await fs.readdir(dir);
  if (!files.length) throw new Error('File hasil unduhan tidak ditemukan.');
  const fullPath = path.join(dir, files[0]);
  const stat = await fs.stat(fullPath);
  if (stat.size > MAX_FILE_BYTES) {
    throw new Error('Ukuran file terlalu besar (>45 MB). Coba durasi lebih pendek.');
  }
  const buffer = await fs.readFile(fullPath);
  return { buffer, fileName: files[0], size: stat.size };
}

export const providers = {
  // Cari video YouTube (ringan, hanya ambil metadata flat)
  async searchYouTube(query, limit = 5) {
    const out = await runYtDlp([
      `ytsearch${limit}:${query}`,
      '--flat-playlist',
      '--dump-json',
      '--no-warnings',
      '--quiet'
    ]);

    return out
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const item = JSON.parse(line);
        return {
          title: item.title || 'Tanpa judul',
          url: item.url?.startsWith('http')
            ? item.url
            : `https://www.youtube.com/watch?v=${item.id}`,
          duration: item.duration_string || item.duration || '-',
          channel: item.channel || item.uploader || '-'
        };
      });
  },

  // Download audio (mp3) atau video ringan (mp4 <=480p)
  async downloadMedia(platform, urlOrQuery, { mode = 'auto' } = {}) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bijibot-dl-'));
    try {
      const target =
        urlOrQuery.startsWith('http://') || urlOrQuery.startsWith('https://')
          ? urlOrQuery
          : `ytsearch1:${urlOrQuery}`;

      const wantAudio =
        mode === 'audio' ||
        platform === 'ytmp3' ||
        platform === 'play' ||
        platform === 'soundcloud';

      const outputTemplate = path.join(dir, 'media.%(ext)s');
      const args = [
        '--no-playlist',
        '--no-warnings',
        '--quiet',
        '--max-filesize', '45M',
        '-o', outputTemplate
      ];

      if (wantAudio) {
        args.push(
          '-f', 'bestaudio[ext=m4a]/bestaudio/best',
          '-x',
          '--audio-format', 'mp3',
          '--audio-quality', '128K'
        );
      } else {
        // Prioritaskan mp4 ringan <=480p agar hemat CPU/RAM di laptop lama
        args.push(
          '-f', 'best[ext=mp4][height<=480]/best[height<=480]/best[ext=mp4]/best'
        );
      }

      args.push(target);
      await runYtDlp(args);

      const file = await findOutputFile(dir);
      return {
        ...file,
        kind: wantAudio ? 'audio' : 'video',
        mimetype: wantAudio ? 'audio/mpeg' : 'video/mp4'
      };
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  },

  async searchWeb(query) {
    throw new Error(`Hubungkan provider Web search untuk: ${query}`);
  },
  async searchImages(query) {
    throw new Error(`Hubungkan provider Image search untuk: ${query}`);
  },
  async searchRingtone(query) {
    throw new Error(`Hubungkan provider Ringtone search untuk: ${query}`);
  }
};