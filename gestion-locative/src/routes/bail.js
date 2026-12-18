// Routes bail : saisie, lecture, modification. Une seule ligne en v1.
import express from 'express';
import { journaliser } from '../db.js';
import { maintenantIso } from '../horloge.js';
import { estZoneEncadree } from '../regles/irl.js';
import { genererEcheances, listerEcheances } from '../echeances.js';
import { montantTotal } from '../bail.js';
import { validerBail } from '../bail.js';
import { ErreurHttp } from '../erreurs.js';

export function routesBail(db) {
  const route = express.Router();

  route.get('/', (req, res) => {
    const bail = db.prepare('SELECT * FROM bail ORDER BY id DESC LIMIT 1').get();
    res.json({ bail: bail || null, echeances: bail ? listerEcheances(db, bail.id) : [] });
  });

  route.post('/', (req, res) => {
    const existant = db.prepare('SELECT id FROM bail LIMIT 1').get();
    if (existant) throw new ErreurHttp('Un bail existe déjà : utilisez PATCH.', 409);
    const champs = validerBail(req.body);
    const maintenant = maintenantIso();
    const info = db.prepare(
      `INSERT INTO bail (locataire_nom, locataire_email, adresse, code_postal, ville, debut, fin,
        duree_mois, loyer_hc, provisions, jour_echeance, depot, clause_revision, trimestre_irl,
        irl_valeur_reference, zone_tendue, statut, created_at, updated_at)
       VALUES (@locataire_nom, @locataire_email, @adresse, @code_postal, @ville, @debut, @fin,
        @duree_mois, @loyer_hc, @provisions, @jour_echeance, @depot, @clause_revision, @trimestre_irl,
        @irl_valeur_reference, @zone_tendue, 'actif', @maintenant, @maintenant)`
    ).run({ ...champs, maintenant });
    const bail = db.prepare('SELECT * FROM bail WHERE id = ?').get(info.lastInsertRowid);
    journaliser(db, { acteur: 'bailleur', action: 'bail_cree', entite: 'bail', entiteId: bail.id, detail: champs });
    genererEcheances(db, bail);
    res.status(201).json({ bail, total_mensuel: montantTotal(bail) });
  });

  route.patch('/', (req, res) => {
    const bail = db.prepare('SELECT * FROM bail ORDER BY id DESC LIMIT 1').get();
    if (!bail) throw new ErreurHttp('Aucun bail à modifier.', 404);
    const maj = validerBail({ ...bail, ...req.body }, { partiel: true });
    db.prepare(
      `UPDATE bail SET locataire_nom = @locataire_nom, locataire_email = @locataire_email,
        adresse = @adresse, code_postal = @code_postal, ville = @ville, debut = @debut, fin = @fin,
        duree_mois = @duree_mois, loyer_hc = @loyer_hc, provisions = @provisions,
        jour_echeance = @jour_echeance, depot = @depot, clause_revision = @clause_revision,
        trimestre_irl = @trimestre_irl, irl_valeur_reference = @irl_valeur_reference,
        zone_tendue = @zone_tendue, statut = @statut, updated_at = @maintenant
       WHERE id = @id`
    ).run({ ...maj, id: bail.id, statut: req.body.statut || bail.statut, maintenant: maintenantIso() });
    const apres = db.prepare('SELECT * FROM bail WHERE id = ?').get(bail.id);
    journaliser(db, {
      acteur: 'bailleur', action: 'bail_modifie', entite: 'bail', entiteId: bail.id,
      detail: { avant: { loyer_hc: bail.loyer_hc, provisions: bail.provisions, fin: bail.fin }, apres: { loyer_hc: apres.loyer_hc, provisions: apres.provisions, fin: apres.fin } },
    });
    genererEcheances(db, apres);
    res.json({ bail: apres, total_mensuel: montantTotal(apres), zone_encadree: estZoneEncadree(apres.code_postal) });
  });

  return route;
}
