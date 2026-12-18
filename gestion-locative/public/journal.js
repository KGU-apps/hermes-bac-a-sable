// Journal d'audit : lecture seule, du plus récent au plus ancien.
import { api, el, message } from './commun.js';

api('/api/journal')
  .then(({ journal }) => {
    document.getElementById('journal').replaceChildren(
      ...journal.map((entree) =>
        el('div', { classe: 'ligne' },
          el('span', {},
            el('strong', { texte: entree.action }),
            el('span', { classe: 'doux', texte: ` ${entree.entite || ''} ${entree.entite_id || ''}` })
          ),
          el('span', { classe: 'doux', texte: `${entree.at.slice(0, 16).replace('T', ' ')} · ${entree.acteur}` })
        )
      )
    );
  })
  .catch((erreur) => { if (erreur.message !== 'session') message(erreur.message, true); });
