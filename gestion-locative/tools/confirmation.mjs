// Outil de recette : affiche le lien public de confirmation d'un appel.
import 'dotenv/config';
import Database from 'better-sqlite3-multiple-ciphers';

const db = new Database(process.env.GL_DB_PATH || 'data/gestion.db');
db.pragma(`key='${process.env.GL_DB_KEY}'`);
const appel = db.prepare('SELECT id, periode, jeton, statut FROM appel ORDER BY id DESC LIMIT 1').get();
if (!appel) {
  console.log('aucun appel');
} else {
  console.log(`${appel.periode} (${appel.statut}) -> ${process.env.GL_BASE_URL || 'http://localhost:8099'}/c/${appel.jeton}`);
}
db.close();
