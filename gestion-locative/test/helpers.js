// Contexte de test : base chiffrée temporaire, horloge figée, transport JSON.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ouvrirDb } from '../src/db.js';
import { creerTransport } from '../src/envoi.js';
import { creerApp } from '../src/app.js';
import { chargerConfig } from '../src/config.js';
import { figerHorloge, reprendreHorloge } from '../src/horloge.js';
import { reinitialiserLimites } from '../src/auth.js';
import { validerBail } from '../src/bail.js';

export const BAIL_TEST = {
  locataire_nom: 'Locataire',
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
};

export function creerContexte({ maintenant = '2026-12-01T08:00:00Z', avecBail = true } = {}) {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gl-test-'));
  reinitialiserLimites();
  const config = chargerConfig({
    GL_DB_PATH: path.join(dossier, 'test.db'),
    GL_DB_KEY: 'cle-de-test',
    GL_BASE_URL: 'http://localhost:8099',
    GL_FROM: 'gestion@example.test',
    GL_TICK_MS: '3600000',
  });
  const db = ouvrirDb(config.dbChemin, config.dbCle);
  const transport = creerTransport(config); // SMTP vide -> JSON
  figerHorloge(maintenant);
  const app = creerApp({ db, config, transport });

  let bail = null;
  if (avecBail) {
    const champs = validerBail(BAIL_TEST);
    const maintenantIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const info = db
      .prepare(
        `INSERT INTO bail (locataire_nom, locataire_email, adresse, code_postal, ville, debut, fin, duree_mois,
          loyer_hc, provisions, jour_echeance, depot, clause_revision, trimestre_irl, irl_valeur_reference,
          zone_tendue, statut, created_at, updated_at)
         VALUES (@locataire_nom, @locataire_email, @adresse, @code_postal, @ville, @debut, @fin, @duree_mois,
          @loyer_hc, @provisions, @jour_echeance, @depot, @clause_revision, @trimestre_irl, @irl_valeur_reference,
          @zone_tendue, 'actif', @maintenantIso, @maintenantIso)`
      )
      .run({ ...champs, maintenantIso });
    bail = db.prepare('SELECT * FROM bail WHERE id = ?').get(info.lastInsertRowid);
  }

  const fermer = () => {
    reprendreHorloge();
    db.close();
    fs.rmSync(dossier, { recursive: true, force: true });
  };
  return { db, config, transport, app, bail, fermer, dossier };
}

// Session bailleur valide + cookie prêt pour supertest.
export async function session(request, ctx) {
  const { jeton } = await request(ctx.app)
    .post('/api/auth/demande')
    .send({ email: ctx.config.emailBailleur || 'bailleur@example.test' })
    .then((r) => r.body);
  const lien = ctx.db.prepare('SELECT jeton FROM liens_magiques ORDER BY rowid DESC LIMIT 1').get();
  const reponse = await request(ctx.app).get('/api/auth/lien').query({ t: lien.jeton });
  const cookie = reponse.headers['set-cookie'];
  return { cookie, jeton };
}
