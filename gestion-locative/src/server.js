// Démarrage : base chiffrée, transport, planificateur interne, écoute HTTP.
import { chargerConfig } from './config.js';
import { ouvrirDb, lireParametre } from './db.js';
import { creerTransport } from './envoi.js';
import { creerApp } from './app.js';
import { genererAppelsDus } from './appel.js';
import { notifierEcheancesDues } from './echeances.js';
import { controleQuotidien } from './relances.js';
import { alerter } from './notifier.js';

// Un tour : appels dus, rappels d'échéances, relances. En mode assisté,
// les appels créés sont seulement signalés au bailleur.
export async function tourPlanificateur(db, config, transport) {
  const crees = genererAppelsDus(db);
  const mode = lireParametre(db, 'mode_envoi', 'assiste');
  for (const appel of crees) {
    if (mode === 'auto') {
      try {
        const { envoyerAppel } = await import('./envoi.js');
        await envoyerAppel(db, config, transport, appel.id, 'systeme');
      } catch (erreur) {
        await alerter(db, config, {
          action: 'echec_envoi', message: `Échec d'envoi de l'appel ${appel.periode} : ${erreur.message}`,
          entite: 'appel', entiteId: appel.id,
        });
      }
    } else {
      await alerter(db, config, {
        action: 'appel_prepare',
        message: `Appel ${appel.periode} prêt (à valider d'un geste dans le tableau de bord).`,
        entite: 'appel',
        entiteId: appel.id,
      });
    }
  }
  const rappels = await notifierEcheancesDues(db, config);
  const relances = await controleQuotidien(db, config, transport);
  return { appels: crees.length, rappels, relances };
}

async function principal() {
  const config = chargerConfig();
  const db = ouvrirDb(config.dbChemin, config.dbCle);
  const transport = creerTransport(config);
  const app = creerApp({ db, config, transport });

  const tour = async () => {
    try {
      await tourPlanificateur(db, config, transport);
    } catch (erreur) {
      console.error('Planificateur :', erreur);
    }
  };
  await tour();
  setInterval(tour, config.tickMs).unref?.();

  app.listen(config.port, () => {
    console.log(`Gestion locative sur http://localhost:${config.port}${transport.reel ? '' : ' (SMTP non configuré : dry-run)'}`);
  });
}

principal().catch((erreur) => {
  console.error(erreur);
  process.exit(1);
});
