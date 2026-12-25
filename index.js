import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import { config } from './config.js';
import { getTextFromMessage } from './lib/media.js';
import { enforceAntiLink, handleAdminCommand } from './commands/admin.js';
import { handleMediaCommand } from './commands/media.js';
import { handleMenuCommand } from './commands/menu.js';
import {
  handleBotCommand,
  isBotEnabledIn,
  isOwnerMessage,
  setGlobalBotEnabled,
  setGroupBotEnabled
} from './lib/bot-state.js';

const ADMIN_COMMANDS = new Set([
  'open', 'groupopen', 'close', 'groupclose',
  'setname', 'subject', 'setdesc', 'desc',
  'tagall', 'hidetag', 'add', 'kick', 'remove',
  'promote', 'demote', 'antilink'
]);

async function startBijiBot() {
  const { state, saveCreds } = await useMultiFileAuthState(config.sessionDir);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false
  });

  if (config.pairingPhone && !sock.authState.creds.registered) {
    setTimeout(async () => {
      const code = await sock.requestPairingCode(config.pairingPhone.replace(/\D/g, ''));
      console.log(`[${config.botName}] Pairing code: ${code}`);
    }, 3000);
  }

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr && !config.pairingPhone) {
      console.log(`[${config.botName}] Scan QR di Linked Devices:`);
      qrcode.generate(qr, { small: true });
    }
    if (connection === 'open') {
      console.log(`[${config.botName}] Aktif (tanpa OpenAI).`);
    }
    if (connection === 'close') {
      const code = lastDisconnect?.error instanceof Boom
        ? lastDisconnect.error.output?.statusCode
        : 0;
      const shouldReconnect = code !== DisconnectReason.loggedOut;
      console.log(`[${config.botName}] Terputus (code=${code}). Reconnect=${shouldReconnect}`);
      if (shouldReconnect) {
        startBijiBot();
      } else {
        console.log(`[${config.botName}] Session logged out. Hapus ${config.sessionDir} lalu link ulang.`);
      }
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      if (!msg.message) continue;

      const from = msg.key.remoteJid;
      const isGroup = from.endsWith('@g.us');
      const body = getTextFromMessage(msg).trim();
      if (!body) continue;

      const owner = await isOwnerMessage({ msg, sock, ownerNumber: config.ownerNumber });
      const normalizedBody = body.replace(/\s+/g, ' ').trim();
      const normalizedPrefix = config.prefix.toLowerCase();
      const isPrefixed = normalizedBody.toLowerCase().startsWith(normalizedPrefix);
      const withoutPrefix = isPrefixed ? normalizedBody.slice(config.prefix.length).trim() : '';
      const [rawCmd, ...args] = withoutPrefix.split(/\s+/);
      const command = (rawCmd || '').toLowerCase();
      const personalBotCommands = new Set(['jomok', 'suki', 'rongawi', 'pesnuk']);

      if (msg.key.fromMe && !(owner && isPrefixed && (command === 'bot' || command === 'grup' || personalBotCommands.has(command)))) continue;
      if (!owner && !isBotEnabledIn(from)) continue;
      if (owner && isPrefixed && command === 'grup' && args.length === 1 && ['jomok', 'suki', 'news'].includes(args[0].toLowerCase())) {
        const action = args[0].toLowerCase();
        if (!isGroup) {
          await sock.sendMessage(from, { text: 'Perintah ini hanya untuk grup.' }, { quoted: msg });
          continue;
        }
        if (action !== 'news') setGroupBotEnabled(from, action === 'jomok');
        const enabled = isBotEnabledIn(from);
        await sock.sendMessage(from, {
          text: `Grup ini dikasai oleh ${enabled ? 'jomok' : 'suki'}`
        }, { quoted: msg });
        continue;
      }
      if (owner && isPrefixed && personalBotCommands.has(command) && args.length === 0) {
        if (command === 'jomok' || command === 'suki') {
          const enabled = command === 'jomok';
          setGlobalBotEnabled(enabled);
          await sock.sendMessage(from, {
            text: `Rongawi kini dikuasai oleh ${enabled ? 'jomok' : 'suki'}`
          }, { quoted: msg });
        } else {
          const enabled = isBotEnabledIn(from);
          await sock.sendMessage(from, {
            text: `Rongawi kini dikuasai oleh ${enabled ? 'jomok' : 'suki'}`
          }, { quoted: msg });
        }
        continue;
      }
      if (owner && command === 'bot' && isPrefixed) {
        try {
          await handleBotCommand({ sock, msg, from, isGroup, args });
        } catch (err) {
          console.error(`[${config.botName}] Error (.bot):`, err);
          await sock.sendMessage(from, { text: `Error: ${err.message}` }, { quoted: msg });
        }
        continue;
      }

      if (isGroup) {
        const deleted = await enforceAntiLink({
          sock,
          msg,
          from,
          body,
          defaultAntiLink: config.defaults.antiLink
        });
        if (deleted) continue;
      }

      if (!isPrefixed) continue;
      const text = args.join(' ');

      try {
        if (command === 'menu' || command === 'help') {
          await handleMenuCommand({ sock, msg, from });
        } else if (ADMIN_COMMANDS.has(command)) {
          await handleAdminCommand({
            sock, msg, from, isGroup, command, args, text,
            defaultAntiLink: config.defaults.antiLink
          });
        } else {
          await handleMediaCommand({ sock, msg, from, command, args, text });
        }
      } catch (err) {
        console.error(`[${config.botName}] Error (.${command}):`, err);
        await sock.sendMessage(from, { text: `Error: ${err.message}` }, { quoted: msg });
      }
    }
  });
}

startBijiBot();
