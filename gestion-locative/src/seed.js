// Jeu de recette : le bail de docs/BAIL.md et les appels de 2026-07 à 2026-12.
// Les mois passés sont importés en `confirme`, décembre reste `prepare`.
import { chargerConfig } from './config.js';
import { ouvrirDb, journaliser } from './db.js';
import { creerAppel, transitionnerStatut } from './appel.js';
import { genererEcheances } from './echeances.js';
import { maintenantIso } from './horloge.js';
import { validerBail } from './bail.js';

const BAIL = {
  locataire_nom: 'Locataire de test',
  locataire_email: 'locataire@example.test',
  adresse: '12 rue des Batignolles',
  code_postal: '75017',
  ville: 'Paris',
  debut: '2026-07-01',
  fin: '2027-07-01',
  loyer_hc: 134000,
  provisions: 8000,
  jour_echeance: 3,
  depot: 280000,
  clause_revision: false,
  trimestre_irl: null,
  irl_valeur_reference: null,
};

const config = chargerConfig({ ...process.env, GL_DB_PATH: process.env.GL_DB_PATH || 'data/gestion.db' });
const db = ouvrirDb(config.dbChemin, config.dbCle);

// Repart d'un état connu : on vide les tables de données (pas la base).
for (const table of ['quittance', 'relance', 'appel', 'echeance', 'journal', 'bail']) {
  db.prepare(`DELETE FROM ${table}`).run();
}

const champs = validerBail(BAIL);
const maintenant = maintenantIso();
const info = db.prepare(
  `INSERT INTO bail (locataire_nom, locataire_email, adresse, code_postal, ville, debut, fin, duree_mois,
    loyer_hc, provisions, jour_echeance, depot, clause_revision, trimestre_irl, irl_valeur_reference,
    zone_tendue, statut, created_at, updated_at)
   VALUES (@locataire_nom, @locataire_email, @adresse, @code_postal, @ville, @debut, @fin, @duree_mois,
    @loyer_hc, @provisions, @jour_echeance, @depot, @clause_revision, @trimestre_irl, @irl_valeur_reference,
    @zone_tendue, 'actif', @maintenant, @maintenant)`
).run({ ...champs, maintenant });
const bail = db.prepare('SELECT * FROM bail WHERE id = ?').get(info.lastInsertRowid);
journaliser(db, { acteur: 'systeme', action: 'seed_bail', entite: 'bail', entiteId: bail.id, detail: { source: 'docs/BAIL.md' } });
genererEcheances(db, bail);

const periodes = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
for (const periode of periodes) {
  const { appel } = creerAppel(db, bail, periode);
  if (periode !== '2026-12') {
    transitionnerStatut(db, appel, 'envoye', { envoye_le: `${periode}-02T08:00:00Z` });
    const envoye = db.prepare('SELECT * FROM appel WHERE id = ?').get(appel.id);
    transitionnerStatut(db, envoye, 'confirme', { confirme_le: `${periode}-05T09:30:00Z`, canal_confirmation: 'import' });
    db.prepare("UPDATE appel SET notes = 'import' WHERE id = ?").run(appel.id);
  }
}

console.log(`Bail ${bail.id} créé : ${periodes.length} appels, 5 importés confirmés, décembre en préparation.`);
console.log('Base :', config.dbChemin);
