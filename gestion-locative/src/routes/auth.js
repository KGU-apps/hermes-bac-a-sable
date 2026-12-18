// Authentification du bailleur : demande de lien, consommation, session, sortie.
import express from 'express';
import {
  COOKIE, demanderLien, consommerLien, fermerSession, limiter, optionsCookie, totpActif,
} from '../auth.js';
import { ErreurHttp } from '../erreurs.js';

export function routesAuth(db, config, transport) {
  const route = express.Router();

  route.post('/demande', async (req, res) => {
    limiter('auth:demande');
    const email = String(req.body.email || config.emailBailleur || '').trim();
    if (!email) throw new ErreurHttp('Adresse mail requise.', 400);
    const resultat = await demanderLien(db, config, transport, email);
    res.json({ ...resultat, totp_requis: totpActif(config) });
  });

  route.get('/lien', (req, res) => {
    const jeton = String(req.query.t || '');
    if (!jeton) throw new ErreurHttp('Jeton manquant.', 400);
    if (totpActif(config) && !req.query.code) {
      const code = String(req.query.code || '');
      return res.type('html').send(
        `<form method="get"><p>Code d'authentification à 6 chiffres :</p>
         <input name="code" inputmode="numeric" autocomplete="one-time-code" required>
         <input type="hidden" name="t" value="${jeton}"><button>Valider</button></form>`
      );
    }
    const { jeton: session } = consommerLien(db, config, jeton, req.query.code);
    res.cookie(COOKIE, session, optionsCookie(config));
    return res.redirect('/');
  });

  route.post('/sortie', (req, res) => {
    const jeton = req.cookies?.[COOKIE];
    if (jeton) fermerSession(db, jeton);
    res.clearCookie(COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  return route;
}
