// Routes appels : liste, préparation, envoi, confirmation manuelle, annulation,
// quittance. Toutes les transitions passent par la machine à états.
import express from 'express';
import fs from 'node:fs';
import { creerAppel, lireAppel, confirmerAppel, transitionnerStatut } from '../appel.js';
import { envoyerAppel } from '../envoi.js';
import { genererQuittance } from '../quittance.js';
import { journaliser } from '../db.js';
import { alerter } from '../notifier.js';
import { maintenantIso } from '../horloge.js';
import { euros } from '../format.js';
import { ErreurHttp } from '../erreurs.js';

export function routesAppels(db, config, transport) {
  const route = express.Router();

  route.get('/', (req, res) => {
    const conditions = [];
    const valeurs = [];
    if (req.query.statut) {
      conditions.push('statut = ?');
      valeurs.push(String(req.query.statut));
    }
    if (req.query.periode) {
      conditions.push('periode = ?');
      valeurs.push(String(req.query.periode));
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const appels = db.prepare(`SELECT * FROM appel ${where} ORDER BY periode DESC`).all(...valeurs);
    res.json({ appels });
  });

  route.post('/', (req, res) => {
    const bail = db.prepare('SELECT * FROM bail ORDER BY id DESC LIMIT 1').get();
    if (!bail) throw new ErreurHttp('Aucun bail : créez-le d’abord.', 404);
    const { appel, cree } = creerAppel(db, bail, String(req.body.periode || ''));
    res.status(cree ? 201 : 200).json({ appel, cree });
  });

  route.get('/:id', (req, res) => {
    const appel = lireAppel(db, Number(req.params.id));
    const relances = db.prepare('SELECT * FROM relance WHERE appel_id = ? ORDER BY niveau').all(appel.id);
    const quittance = db.prepare('SELECT * FROM quittance WHERE appel_id = ?').get(appel.id) || null;
    const journal = db.prepare("SELECT * FROM journal WHERE entite = 'appel' AND entite_id = ? ORDER BY at").all(appel.id);
    res.json({ appel, relances, quittance, journal });
  });

  route.post('/:id/envoyer', async (req, res) => {
    const resultat = await envoyerAppel(db, config, transport, Number(req.params.id));
    await alerter(db, config, {
      action: 'appel_a_confirmer',
      message: `Appel ${resultat.appel.periode} envoyé au locataire (${euros(resultat.appel.montant_total)})${resultat.reel ? '' : ' — mode dry-run, rien n’est parti'}.`,
      entite: 'appel',
      entiteId: resultat.appel.id,
    });
    res.json(resultat);
  });

  route.post('/:id/confirmer-manuel', (req, res) => {
    const appel = lireAppel(db, Number(req.params.id));
    const { appel: apres, idempotent } = confirmerAppel(db, appel, { canal: 'saisie', acteur: 'bailleur' });
    if (!idempotent) {
      journaliser(db, {
        acteur: 'bailleur', action: 'confirmation_manuelle', entite: 'appel', entiteId: appel.id,
        detail: { note: req.body.note || null },
      });
    }
    res.json({ appel: apres, idempotent });
  });

  route.post('/:id/annuler', (req, res) => {
    const appel = lireAppel(db, Number(req.params.id));
    const motif = String(req.body.motif || '').trim();
    if (!motif) throw new ErreurHttp('Motif obligatoire pour annuler.', 400);
    const apres = transitionnerStatut(db, appel, 'annule', { notes: motif, updated_at: maintenantIso() });
    journaliser(db, { acteur: 'bailleur', action: 'appel_annule', entite: 'appel', entiteId: appel.id, detail: { motif } });
    res.json({ appel: apres });
  });

  route.get('/:id/quittance.pdf', (req, res) => {
    const { chemin, numero } = genererQuittance(db, config.dbChemin, Number(req.params.id));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${numero}.pdf"`);
    fs.createReadStream(chemin).pipe(res);
  });

  return route;
}
