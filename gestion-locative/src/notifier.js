// Alertes au bailleur : Telegram si configuré, toujours tracées au journal.
import { journaliser } from './db.js';

export async function alerter(db, config, { action, message, entite = null, entiteId = null, detail = {} }) {
  journaliser(db, { acteur: 'systeme', action, entite, entiteId, detail: { ...detail, message } });
  if (!config.telegram.token || !config.telegram.chatId) return { envoye: false };
  try {
    const reponse = await fetch(`https://api.telegram.org/bot${config.telegram.token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: config.telegram.chatId, text: message, disable_web_page_preview: true }),
    });
    return { envoye: reponse.ok };
  } catch {
    return { envoye: false };
  }
}
