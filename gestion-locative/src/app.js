// Création de l'app Express (aucun listen : voir server.js et les tests).
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COOKIE, sessionValide } from './auth.js';
import { ErreurHttp } from './erreurs.js';
import { routesAuth } from './routes/auth.js';
import { routesBail } from './routes/bail.js';
import { routesAppels } from './routes/appels.js';
import { routesConfirmation } from './routes/confirmation.js';
import { routesEcheances } from './routes/echeances.js';

const ici = path.dirname(fileURLToPath(import.meta.url));

// Lecture minimale des cookies : pas de dépendance supplémentaire.
function cookies(req, _res, suivant) {
  const entete = req.headers.cookie || '';
  req.cookies = Object.fromEntries(
    entete
      .split(';')
      .map((partie) => partie.trim())
      .filter(Boolean)
      .map((partie) => {
        const i = partie.indexOf('=');
        return [decodeURIComponent(partie.slice(0, i)), decodeURIComponent(partie.slice(i + 1))];
      })
  );
  suivant();
}

export function creerApp({ db, config, transport }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  app.use((req, res, suivant) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'"
    );
    if (config.baseUrl.startsWith('https://')) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    suivant();
  });

  app.use(express.json({ limit: '64kb' }));
  app.use(cookies);

  // Public : page de confirmation (aucune session) et UI statique.
  app.use('/c', routesConfirmation(db, config));

  // Auth (hors session, par définition).
  app.use('/api/auth', routesAuth(db, config, transport));

  // Tout le reste de l'API exige une session bailleur.
  app.use('/api', (req, res, suivant) => {
    const session = sessionValide(db, req.cookies?.[COOKIE]);
    if (!session) throw new ErreurHttp('Session requise.', 401);
    req.session = session;
    suivant();
  });
  app.use('/api/bail', routesBail(db));
  app.use('/api/appels', routesAppels(db, config, transport));
  app.use('/api/echeances', routesEcheances(db));
  app.get('/api/journal', (req, res) => {
    const limite = Math.min(Number(req.query.limite || 200), 1000);
    res.json({ journal: db.prepare('SELECT * FROM journal ORDER BY id DESC LIMIT ?').all(limite) });
  });
  app.get('/api/session', (req, res) => {
    res.json({ email: req.session.email, expire_le: req.session.expire_le });
  });

  app.use(express.static(path.join(ici, '..', 'public'), { index: 'index.html' }));

  app.use((req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ erreur: 'Route inconnue.' });
    return res.status(404).type('html').send('<p>Page inconnue. <a href="/">Tableau de bord</a></p>');
  });

  // eslint-disable-next-line no-unused-vars
  app.use((erreur, req, res, suivant) => {
    const statut = erreur instanceof ErreurHttp ? erreur.statut : 500;
    if (statut >= 500) console.error(erreur);
    res.status(statut).json({ erreur: statut >= 500 ? 'Erreur interne.' : erreur.message });
  });

  return app;
}
