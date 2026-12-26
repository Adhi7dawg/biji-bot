import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { config } from '../config.js';

const execFileAsync = promisify(execFile);

const MAX_BUFFER = 10 * 1024 * 1024; // 10 MB untuk stdout metadata JSON
const MAX_FILE_BYTES = 45 * 1024 * 1024; // Batas aman kirim media WA (~45 MB)

export async function convertFileToPdf(buffer, fileName = 'document') {
  if (!buffer?.length) throw new Error('File yang dikirim kosong.');
  if (buffer.length > MAX_FILE_BYTES) throw new Error('Ukuran file maksimal 45 MB.');

  const safeName = path.basename(fileName || 'document').replace(/[<>:"/\\|?*\0]/g, '_');
  const extension = path.extname(safeName);
  if (!extension) throw new Error('File harus memiliki ekstensi agar formatnya bisa dikenali LibreOffice.');

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bijibot-pdf-'));
  const inputPath = path.join(dir, safeName);
  const outputPath = path.join(dir, `${path.basename(safeName, extension)}.pdf`);
  const profilePath = path.join(dir, 'profile');
  try {
    await fs.writeFile(inputPath, buffer);
    try {
      await execFileAsync(config.libreOfficePath, [
        '--headless',
        `-env:UserInstallation=${pathToFileURL(profilePath).href}`,
        '--convert-to', 'pdf',
        '--outdir', dir,
        inputPath
      ], {
        maxBuffer: MAX_BUFFER,
        timeout: 120_000,
        windowsHide: true
      });
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new Error('LibreOffice tidak ditemukan. Instal LibreOffice atau atur LIBREOFFICE_PATH di .env.');
      }
      throw error;
    }

    let pdf;
    try {
      pdf = await fs.readFile(outputPath);
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new Error('LibreOffice tidak menghasilkan PDF. Pastikan format file didukung.');
      }
      throw error;
    }
    if (!pdf.length || pdf.subarray(0, 5).toString() !== '%PDF-') {
      throw new Error('Hasil konversi LibreOffice bukan file PDF yang valid.');
    }
    if (pdf.length > MAX_FILE_BYTES) throw new Error('Hasil PDF melebihi batas kirim WhatsApp 45 MB.');
    return pdf;
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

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

export async function convertWithMarkItDown({ buffer, fileName, url } = {}) {
  if (url) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error('URL tidak valid. Sertakan http:// atau https://');
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('Hanya URL http/https yang didukung.');
    }
    const { stdout } = await execFileAsync('markitdown', [parsed.toString()], {
      maxBuffer: MAX_BUFFER,
      timeout: 60_000
    });
    return stdout.trim();
  }

  if (!buffer) throw new Error('Tidak ada file atau URL untuk dikonversi.');

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bijibot-md-'));
  const safeName = (fileName || 'input.bin').replace(/[^\w.-]/g, '_');
  const inPath = path.join(dir, safeName);
  try {
    await fs.writeFile(inPath, buffer);
    const { stdout } = await execFileAsync('markitdown', [inPath], {
      maxBuffer: MAX_BUFFER,
      timeout: 60_000
    });
    return stdout.trim();
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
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
      try {
        await runYtDlp(args);
      } catch (error) {
        const details = `${error.stderr || ''}\n${error.message || ''}`;
        const isForbidden = /\b403\b|forbidden/i.test(details);
        if (!wantAudio || !isForbidden) throw error;

        // Some YouTube player clients return media URLs that are rejected with 403.
        for (const file of await fs.readdir(dir)) {
          await fs.rm(path.join(dir, file), { recursive: true, force: true });
        }
        try {
          await runYtDlp([
            ...args.slice(0, -1),
            '--extractor-args', 'youtube:player_client=default,-android_sdkless',
            target
          ]);
        } catch (retryError) {
          const retryDetails = `${retryError.stderr || ''}\n${retryError.message || ''}`;
          if (/\b403\b|forbidden/i.test(retryDetails)) {
            throw new Error('YouTube masih menolak unduhan audio (HTTP 403). Perbarui yt-dlp di Termux dengan: pip install -U "yt-dlp[default]", lalu restart bot.');
          }
          throw retryError;
        }
      }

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
  },
  async searchSoundEffect(query) {
    throw new Error(`Hubungkan provider SFX/MyInstants untuk: ${query}`);
  }
};
