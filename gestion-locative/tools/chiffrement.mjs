import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3-multiple-ciphers';
import { ouvrirDb } from '../src/db.js';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-'));
const fichier = path.join(dossier, 't.db');
const db = ouvrirDb(fichier, 'k');
db.prepare(
  `INSERT INTO bail (debut, fin, duree_mois, loyer_hc, provisions, jour_echeance, created_at, updated_at)
   VALUES ('2026-07-01','2027-07-01',12,1,0,3,'x','x')`
).run();
db.close();

const sans = new Database(fichier);
try {
  console.log('sans cle ->', sans.prepare('SELECT COUNT(*) AS n FROM bail').get());
} catch (erreur) {
  console.log('sans cle erreur ->', erreur.message);
}
sans.close();

const avec = new Database(fichier);
avec.pragma("key='k'");
console.log('avec cle ->', avec.prepare('SELECT COUNT(*) AS n FROM bail').get());
console.log('lignes ->', avec.prepare('SELECT id, debut FROM bail').all());
avec.close();
console.log('octets entete ->', fs.readFileSync(fichier).subarray(0, 16).toString('hex'));
