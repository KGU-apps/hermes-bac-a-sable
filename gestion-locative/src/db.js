// Ouverture de la base SQLite chiffrée + migrations.
import Database from 'better-sqlite3-multiple-ciphers';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url));

export function ouvrirDb(chemin, cle) {
  if (!cle) throw new Error('GL_DB_KEY manquante : la base doit être chiffrée.');
  const dossier = path.dirname(path.resolve(chemin));
  fs.mkdirSync(dossier, { recursive: true });
  const db = new Database(chemin);
  db.pragma(`key='${String(cle).replace(/'/g, "''")}'`);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrer(db);
  return db;
}

function migrer(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS _migrations (nom TEXT PRIMARY KEY, appliquee_le TEXT NOT NULL)`);
  const deja = new Set(db.prepare('SELECT nom FROM _migrations').all().map((l) => l.nom));
  const dossier = path.join(ici, 'migrations');
  const fichiers = fs.readdirSync(dossier).filter((f) => f.endsWith('.sql')).sort();
  const noter = db.prepare('INSERT INTO _migrations (nom, appliquee_le) VALUES (?, ?)');
  for (const fichier of fichiers) {
    if (deja.has(fichier)) continue;
    const sql = fs.readFileSync(path.join(dossier, fichier), 'utf8');
    db.transaction(() => {
      db.exec(sql);
      noter.run(fichier, new Date().toISOString());
    })();
  }
}

// Journal en insertion seule — jamais de mise à jour.
export function journaliser(db, { acteur, action, entite = null, entiteId = null, detail = {} }) {
  db.prepare(
    'INSERT INTO journal (at, acteur, action, entite, entite_id, detail) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    new Date().toISOString(),
    acteur,
    action,
    entite,
    entiteId,
    JSON.stringify(detail)
  );
}

export function lireParametre(db, cle, defaut) {
  const ligne = db.prepare('SELECT valeur FROM parametres WHERE cle = ?').get(cle);
  return ligne ? JSON.parse(ligne.valeur) : defaut;
}

export function ecrireParametre(db, cle, valeur) {
  db.prepare(
    'INSERT INTO parametres (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur'
  ).run(cle, JSON.stringify(valeur));
}
