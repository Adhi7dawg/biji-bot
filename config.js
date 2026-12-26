import 'dotenv/config';

export const config = {
  botName: 'BijiBot',
  prefix: 'biji',
  ownerNumber: process.env.OWNER_NUMBER || '',
  sessionDir: process.env.SESSION_DIR || './sessions/bijibot-auth',
  pairingPhone: process.env.BOT_PHONE || '',
  defaults: {
    antiLink: true
  },
  sticker: {
    packname: process.env.STICKER_PACK || 'BijiBot',
    author: process.env.STICKER_AUTHOR || 'Multi-Device'
  },
  // Opsional: isi jika ingin pakai endpoint translate sendiri (mis. LibreTranslate)
  translateEndpoint: process.env.TRANSLATE_ENDPOINT || 'https://translate.googleapis.com/translate_a/single',
  libreOfficePath: process.env.LIBREOFFICE_PATH || 'soffice'
};
