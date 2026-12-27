import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const MAX_FILE_BYTES = 45 * 1024 * 1024;
const MAX_BUFFER = 10 * 1024 * 1024;

function validateBuffer(buffer) {
  if (!buffer?.length) throw new Error('File yang dikirim kosong.');
  if (buffer.length > MAX_FILE_BYTES) throw new Error('Ukuran file maksimal 45 MB.');
}

function binaryError(error, binary, setup) {
  if (error.code === 'ENOENT') return new Error(`${binary} tidak ditemukan. ${setup}`);
  if (error.code === 'EACCES' || error.code === 'EPERM') return new Error(`${binary} tidak dapat dijalankan. Periksa izin executable dan konfigurasi path.`);
  return error;
}

async function withInputFile(buffer, fileName, prefix, run) {
  validateBuffer(buffer);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  const inputPath = path.join(dir, path.basename(fileName));
  try {
    await fs.writeFile(inputPath, buffer);
    return await run(inputPath);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export async function textToMarkdown(buffer) {
  validateBuffer(buffer);
  return buffer.toString('utf8').trim();
}

export async function docxToMarkdown(buffer, fileName = 'document.docx') {
  return withInputFile(buffer, fileName, 'bijibot-md-', async (inputPath) => {
    try {
      const { stdout } = await execFileAsync(process.env.PANDOC_PATH || 'pandoc', [inputPath, '--to=markdown'], {
        maxBuffer: MAX_BUFFER, timeout: 60_000, windowsHide: true
      });
      return stdout.trim();
    } catch (error) {
      throw binaryError(error, 'Pandoc', 'Instal Pandoc atau atur PANDOC_PATH di .env.');
    }
  });
}

export async function pdfToMarkdown(buffer, fileName = 'document.pdf') {
  return withInputFile(buffer, fileName, 'bijibot-pdfmd-', async (inputPath) => {
    try {
      const { stdout } = await execFileAsync(process.env.PDFTOTEXT_PATH || 'pdftotext', ['-layout', inputPath, '-'], {
        maxBuffer: MAX_BUFFER, timeout: 60_000, windowsHide: true
      });
      return stdout.trim();
    } catch (error) {
      throw binaryError(error, 'pdftotext', 'Instal Poppler (pdftotext) atau atur PDFTOTEXT_PATH di .env.');
    }
  });
}

export async function imageToMarkdown(buffer, fileName = 'image.png') {
  return withInputFile(buffer, fileName, 'bijibot-imgmd-', async (inputPath) => {
    try {
      const { stdout } = await execFileAsync(process.env.TESSERACT_PATH || 'tesseract', [inputPath, 'stdout'], {
        maxBuffer: MAX_BUFFER, timeout: 60_000, windowsHide: true
      });
      return stdout.trim();
    } catch (error) {
      throw binaryError(error, 'Tesseract OCR', 'Instal Tesseract atau atur TESSERACT_PATH di .env.');
    }
  });
}

const handlers = {
  txt: textToMarkdown,
  docx: docxToMarkdown,
  pdf: pdfToMarkdown,
  png: imageToMarkdown,
  jpg: imageToMarkdown,
  jpeg: imageToMarkdown,
  webp: imageToMarkdown
};

export function markdownHandlerFor(fileName) {
  const extension = path.extname(fileName || '').slice(1).toLowerCase();
  return handlers[extension] || null;
}
