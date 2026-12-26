import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { downloadContentFromMessage } from '@whiskeysockets/baileys';

const execFileAsync = promisify(execFile);

export function unwrapMessage(msg) {
  let m = msg.message;
  while (m?.ephemeralMessage || m?.viewOnceMessage || m?.viewOnceMessageV2) {
    m = m.ephemeralMessage?.message || m.viewOnceMessage?.message || m.viewOnceMessageV2?.message;
  }
  return m;
}

export function getTextFromMessage(msg) {
  const m = unwrapMessage(msg);
  if (!m) return '';
  return m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption || '';
}

export async function downloadMediaFromMsg(msg, preferredType) {
  const m = unwrapMessage(msg);
  const quoted = m?.extendedTextMessage?.contextInfo?.quotedMessage;
  const target = quoted ? unwrapMessage({ message: quoted }) : m;
  if (!target) return null;

  const map = [
    ['imageMessage', 'image'],
    ['videoMessage', 'video'],
    ['stickerMessage', 'sticker'],
    ['audioMessage', 'audio'],
    ['documentMessage', 'document']
  ];
  for (const [key, mediaType] of map) {
    if (target[key] && (!preferredType || preferredType === mediaType)) {
      const stream = await downloadContentFromMessage(target[key], mediaType);
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      return { buffer: Buffer.concat(chunks), type: mediaType, isAnimated: Boolean(target[key]?.isAnimated) };
    }
  }
  return null;
}

async function withTempFiles(inputExt, outputExt, buffer, fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bijibot-'));
  const inputPath = path.join(dir, `in.${inputExt}`);
  const outputPath = path.join(dir, `out.${outputExt}`);
  try {
    await fs.writeFile(inputPath, buffer);
    await fn(inputPath, outputPath);
    return await fs.readFile(outputPath);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export async function toStickerWebp(buffer, mediaType = 'image') {
  const inExt = mediaType === 'video' ? 'mp4' : 'jpg';
  return withTempFiles(inExt, 'webp', buffer, async (inPath, outPath) => {
    const args = ['-y', '-i', inPath];
    if (mediaType === 'video') args.push('-t', '8');
    args.push('-vf', 'fps=12,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:-1:-1:color=0x00000000', '-vcodec', 'libwebp');
    if (mediaType === 'video') args.push('-loop', '0', '-preset', 'default', '-an', '-vsync', '0');
    args.push(outPath);
    await execFileAsync('ffmpeg', args);
  });
}

export async function stickerToImage(webpBuffer) {
  return withTempFiles('webp', 'png', webpBuffer, async (inPath, outPath) => {
    await execFileAsync('ffmpeg', ['-y', '-i', inPath, outPath]);
  });
}

export async function stickerToVideo(webpBuffer) {
  return withTempFiles('webp', 'mp4', webpBuffer, async (inPath, outPath) => {
    await execFileAsync('ffmpeg', ['-y', '-i', inPath, '-movflags', 'faststart', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', outPath]);
  });
}

export function buildCertificateSvg(recipient, course = 'BijiBot Community Award') {
  const safeRecipient = String(recipient).replace(/[<>&"]/g, '');
  const safeCourse = String(course).replace(/[<>&"]/g, '');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <rect width="1200" height="800" fill="#faf7f0"/><rect x="40" y="40" width="1120" height="720" fill="none" stroke="#1f3a52" stroke-width="8"/>
  <text x="600" y="180" text-anchor="middle" font-size="54" font-family="Georgia, serif" fill="#1f3a52">CERTIFICATE OF ACHIEVEMENT</text>
  <text x="600" y="300" text-anchor="middle" font-size="28" font-family="Arial, sans-serif" fill="#555">Presented to</text>
  <text x="600" y="410" text-anchor="middle" font-size="64" font-family="Georgia, serif" fill="#111">${safeRecipient}</text>
  <text x="600" y="520" text-anchor="middle" font-size="28" font-family="Arial, sans-serif" fill="#333">${safeCourse}</text>
  <text x="600" y="670" text-anchor="middle" font-size="22" font-family="Arial, sans-serif" fill="#777">Issued by BijiBot</text>
</svg>`);
}

export async function buildSoundStickerMp4(mediaBuffer, mediaType, audioBuffer, durationSec = 5) {
  const safeDur = durationSec === 10 ? 10 : 5;
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bijibot-sfx-'));
  const vIn = path.join(dir, mediaType === 'video' ? 'in.mp4' : 'in.jpg');
  const aIn = path.join(dir, 'audio.mp3');
  const out = path.join(dir, 'soundsticker.mp4');
  try {
    await fs.writeFile(vIn, mediaBuffer);
    await fs.writeFile(aIn, audioBuffer);
    const args = ['-y'];
    if (mediaType === 'image') args.push('-loop', '1');
    args.push('-i', vIn, '-i', aIn, '-t', String(safeDur), '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:-1:-1:color=black', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', out);
    await execFileAsync('ffmpeg', args);
    return await fs.readFile(out);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export async function buildStatusVideo916(mediaBuffer, mediaType, audioBuffer, durationSec = 5) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bijibot-st-'));
  const vIn = path.join(dir, mediaType === 'video' ? 'in.mp4' : 'in.jpg');
  const out = path.join(dir, 'status.mp4');
  try {
    await fs.writeFile(vIn, mediaBuffer);
    if (audioBuffer) await fs.writeFile(path.join(dir, 'audio.mp3'), audioBuffer);
    const args = ['-y'];
    if (mediaType === 'image') args.push('-loop', '1');
    args.push('-i', vIn);
    if (audioBuffer) args.push('-i', path.join(dir, 'audio.mp3'));
    args.push('-t', String(durationSec), '-vf', 'scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:-1:-1:color=black', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p');
    if (audioBuffer) args.push('-c:a', 'aac', '-map', '0:v:0', '-map', '1:a:0');
    else args.push('-an');
    args.push('-movflags', '+faststart', out);
    await execFileAsync('ffmpeg', args);
    return await fs.readFile(out);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}
