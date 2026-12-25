export const groupSettings = new Map();

export function getGroupConfig(jid, defaultAntiLink = true) {
  if (!groupSettings.has(jid)) {
    groupSettings.set(jid, { antiLink: defaultAntiLink });
  }
  return groupSettings.get(jid);
}

function extractTargets(msg, args) {
  const ctx = msg.message?.extendedTextMessage?.contextInfo;
  const mentions = ctx?.mentionedJid || [];
  if (mentions.length) return mentions;
  if (ctx?.participant) return [ctx.participant];
  return args
    .map((v) => v.replace(/\D/g, ''))
    .filter(Boolean)
    .map((num) => `${num}@s.whatsapp.net`);
}

export async function handleAdminCommand({ sock, msg, from, isGroup, command, args, text, defaultAntiLink }) {
  if (!isGroup) {
    await sock.sendMessage(from, { text: 'Perintah ini hanya untuk grup.' }, { quoted: msg });
    return;
  }

  const meta = await sock.groupMetadata(from);
  const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
  const senderId = msg.key.participant || from;

  const isBotAdmin = meta.participants.some(
    (p) => p.id === botId && (p.admin === 'admin' || p.admin === 'superadmin')
  );
  const isSenderAdmin = meta.participants.some(
    (p) => p.id === senderId && (p.admin === 'admin' || p.admin === 'superadmin')
  );

  if (!isSenderAdmin) {
    await sock.sendMessage(from, { text: 'Hanya admin grup yang bisa memakai perintah ini.' }, { quoted: msg });
    return;
  }
  if (!isBotAdmin) {
    await sock.sendMessage(from, { text: 'Jadikan BijiBot sebagai admin dulu.' }, { quoted: msg });
    return;
  }

  const targets = extractTargets(msg, args);
  const gCfg = getGroupConfig(from, defaultAntiLink);

  switch (command) {
    case 'open':
    case 'groupopen':
      await sock.groupSettingUpdate(from, 'not_announcement');
      await sock.sendMessage(from, { text: 'Grup dibuka.' });
      break;

    case 'close':
    case 'groupclose':
      await sock.groupSettingUpdate(from, 'announcement');
      await sock.sendMessage(from, { text: 'Grup ditutup (khusus admin).' });
      break;

    case 'setname':
    case 'subject':
      if (!text) return sock.sendMessage(from, { text: 'Format: .setname <nama baru>' });
      await sock.groupUpdateSubject(from, text);
      await sock.sendMessage(from, { text: `Nama grup diubah jadi: ${text}` });
      break;

    case 'setdesc':
    case 'desc':
      await sock.groupUpdateDescription(from, text || '');
      await sock.sendMessage(from, { text: 'Deskripsi grup diperbarui.' });
      break;

    case 'tagall':
    case 'hidetag': {
      const mentions = meta.participants.map((p) => p.id);
      await sock.sendMessage(from, { text: text || 'Perhatian semuanya!', mentions });
      break;
    }

    case 'add':
      if (!targets.length) return sock.sendMessage(from, { text: 'Sertakan nomor / reply / mention.' });
      await sock.groupParticipantsUpdate(from, targets, 'add');
      await sock.sendMessage(from, { text: 'Permintaan tambah diproses.', mentions: targets });
      break;

    case 'kick':
    case 'remove':
      if (!targets.length) return sock.sendMessage(from, { text: 'Mention / reply / nomor untuk kick.' });
      await sock.groupParticipantsUpdate(from, targets, 'remove');
      await sock.sendMessage(from, { text: 'Member dikeluarkan.', mentions: targets });
      break;

    case 'promote':
      if (!targets.length) return sock.sendMessage(from, { text: 'Mention / reply untuk promote.' });
      await sock.groupParticipantsUpdate(from, targets, 'promote');
      await sock.sendMessage(from, { text: 'Dipromosikan jadi admin.', mentions: targets });
      break;

    case 'demote':
      if (!targets.length) return sock.sendMessage(from, { text: 'Mention / reply untuk demote.' });
      await sock.groupParticipantsUpdate(from, targets, 'demote');
      await sock.sendMessage(from, { text: 'Diturunkan dari admin.', mentions: targets });
      break;

    case 'antilink':
      if (args[0] === 'on') gCfg.antiLink = true;
      else if (args[0] === 'off') gCfg.antiLink = false;
      else gCfg.antiLink = !gCfg.antiLink;
      await sock.sendMessage(from, { text: `Anti-link: *${gCfg.antiLink ? 'ON' : 'OFF'}*.` });
      break;
  }
}

export async function enforceAntiLink({ sock, msg, from, body, defaultAntiLink }) {
  const gCfg = getGroupConfig(from, defaultAntiLink);
  if (!gCfg.antiLink) return false;
  if (!/(https?:\/\/|chat\.whatsapp\.com\/|t\.me\/)/i.test(body)) return false;

  const meta = await sock.groupMetadata(from);
  const senderId = msg.key.participant || from;
  const senderAdmin = meta.participants.some(
    (p) => p.id === senderId && (p.admin === 'admin' || p.admin === 'superadmin')
  );
  if (senderAdmin) return false;

  await sock.sendMessage(from, { delete: msg.key });
  await sock.sendMessage(from, {
    text: `Link dilarang di grup ini, @${senderId.split('@')[0]}.`,
    mentions: [senderId]
  });
  return true;
}