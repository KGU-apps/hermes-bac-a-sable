// Configuration : tout vient de l'environnement (.env), aucun secret en dur.
import 'dotenv/config';

export function chargerConfig(env = process.env) {
  return {
    dbChemin: env.GL_DB_PATH || 'data/gestion.db',
    dbCle: env.GL_DB_KEY || '',
    baseUrl: (env.GL_BASE_URL || 'http://localhost:8099').replace(/\/$/, ''),
    port: Number(env.GL_PORT || 8099),
    expediteur: env.GL_FROM || 'gestion@localhost',
    emailBailleur: env.GL_BAILLEUR_EMAIL || '',
    totpSecret: env.GL_TOTP_SECRET || '',
    smtp: {
      host: env.GL_SMTP_HOST || '',
      port: Number(env.GL_SMTP_PORT || 587),
      user: env.GL_SMTP_USER || '',
      pass: env.GL_SMTP_PASS || '',
    },
    telegram: {
      token: env.GL_TELEGRAM_TOKEN || '',
      chatId: env.GL_TELEGRAM_CHAT_ID || '',
    },
    tickMs: Number(env.GL_TICK_MS || 3600000),
  };
}
