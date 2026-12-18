// Routes échéances : consultation et pointage.
import express from 'express';
import { listerEcheances, majEcheance } from '../echeances.js';
import { ErreurHttp } from '../erreurs.js';

export function routesEcheances(db) {
  const route = express.Router();
  const bailCourant = () => db.prepare('SELECT * FROM bail ORDER BY id DESC LIMIT 1').get();

  route.get('/', (req, res) => {
    const bail = bailCourant();
    if (!bail) return res.json({ echeances: [] });
    return res.json({ echeances: listerEcheances(db, bail.id) });
  });

  route.patch('/:id', (req, res) => {
    res.json({ echeance: majEcheance(db, Number(req.params.id), req.body || {}) });
  });

  route.get('/irl', (req, res) => {
    const bail = bailCourant();
    if (!bail) throw new ErreurHttp('Aucun bail.', 404);
    res.json({
      clause_revision: Boolean(bail.clause_revision),
      revision_possible: Boolean(bail.clause_revision),
      message: bail.clause_revision
        ? 'Clause présente : calcul du plafond disponible.'
        : 'Pas de clause de révision : aucune hausse possible pendant la vie du bail.',
    });
  });

  return route;
}
