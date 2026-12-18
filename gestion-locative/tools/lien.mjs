// Outil de recette : affiche l'URL du dernier lien magique (usage local).
import 'dotenv/config';
import Database from 'better-sqlite3-multiple-ciphers';

const db = new Database(process.env.GL_DB_PATH || 'data/gestion.db');
db.pragma(`key='${process.env.GL_DB_KEY}'`);
const lien = db.prepare('SELECT jeton, expire_le FROM liens_magiques ORDER BY rowid DESC LIMIT 1').get();
if (!lien) {
  console.log('aucun lien');
} else {
  console.log(`${process.env.GL_BASE_URL || 'http://localhost:8099'}/api/auth/lien?t=${lien.jeton} (expire ${lien.expire_le})`);
}
db.close();
