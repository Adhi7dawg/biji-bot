import fs from 'node:fs';
import path from 'node:path';

const statePath = path.resolve(process.cwd(), 'data', 'bot-state.json');

function readState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    return {
      enabled: parsed.enabled !== false,
      disabledGroups: Array.isArray(parsed.disabledGroups)
        ? parsed.disabledGroups.filter((jid) => typeof jid === 'string')
        : []
    };
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('[BijiBot] Could not read bot state:', err.message);
    return { enabled: true, disabledGroups: [] };
  }
}

const state = readState();

function persist() {
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

export function isBotEnabledIn(from) {
  return state.enabled && (!from?.endsWith('@g.us') || !state.disabledGroups.includes(from));
}

export function setGlobalBotEnabled(enabled) {
  state.enabled = enabled;
  persist();
}

export function setGroupBotEnabled(from, enabled) {
  const groups = new Set(state.disabledGroups);
  if (enabled) groups.delete(from);
  else groups.add(from);
  state.disabledGroups = [...groups];
  persist();
}

export function getBotState(from) {
  return { global: state.enabled, group: from?.endsWith('@g.us') ? !state.disabledGroups.includes(from) : null };
}

function phoneNumber(value) {
  if (typeof value !== 'string' || !value.includes('@s.whatsapp.net')) return '';
  return value.split('@')[0].split(':')[0].replace(/\D/g, '');
}

export async function isOwnerMessage({ msg, sock, ownerNumber }) {
  if (msg.key?.fromMe) return true;
  const configured = String(ownerNumber || '').replace(/\D/g, '');
  if (!configured) return false;

  const key = msg.key || {};
  const candidates = [
    key.participant, key.participantAlt, key.participantPn, key.participantLid,
    key.senderPn, key.senderLid,
    key.remoteJid, key.remoteJidAlt
  ];
  const info = msg.message?.extendedTextMessage?.contextInfo;
  candidates.push(info?.participant, ...(info?.mentionedJid || []));

  if (sock.signalRepository?.lidMapping?.getPNForLID) {
    for (const jid of [...candidates]) {
      if (typeof jid === 'string' && jid.endsWith('@lid')) {
        try {
          candidates.push(await sock.signalRepository.lidMapping.getPNForLID(jid));
        } catch {
          // Alternate PN fields remain available when a local LID mapping is absent.
        }
      }
    }
  }
  return candidates.some((jid) => phoneNumber(jid) === configured);
}

export async function handleBotCommand({ sock, msg, from, isGroup, args }) {
  const [scope, action] = args.map((arg) => arg.toLowerCase());
  if (scope === 'status' && !action) {
    const current = getBotState(from);
    const groupStatus = isGroup ? `\nGrup ini: *${current.group ? 'ON' : 'OFF'}* lurr😹` : '';
    await sock.sendMessage(from, {
      text: `Bot global: *${current.global ? 'ON' : 'OFF'}*${groupStatus}`
    }, { quoted: msg });
    return;
  }

  if (scope === 'group' && (action === 'on' || action === 'off')) {
    if (!isGroup) {
      await sock.sendMessage(from, { text: 'Perintah ini hanya untuk grup.' }, { quoted: msg });
      return;
    }
    setGroupBotEnabled(from, action === 'on');
    await sock.sendMessage(from, { text: `Bot grup: *${action.toUpperCase()}*.` }, { quoted: msg });
    return;
  }

  if ((scope === 'on' || scope === 'off') && !action) {
    setGlobalBotEnabled(scope === 'on');
    await sock.sendMessage(from, { text: `Bot global: *${scope.toUpperCase()}*.` }, { quoted: msg });
    return;
  }

  await sock.sendMessage(from, {
    text: 'Format: biji bot on|off|status atau biji bot group on|off.'
  }, { quoted: msg });
}
