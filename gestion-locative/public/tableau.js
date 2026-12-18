// Tableau de bord : appels à valider, état des échéances, avertissement IRL.
import { api, el, euros, dateFr, message } from './commun.js';

const LIBELLES_STATUT = {
  prepare: 'à envoyer',
  envoye: 'envoyé',
  relance1: 'relance 1',
  relance2: 'relance 2',
  confirme: 'confirmé',
  litige: 'litige',
  annule: 'annulé',
};

const LIBELLES_ECHEANCE = {
  conge_bailleur: "Fenêtre d'envoi du congé bailleur (3 mois)",
  fin_bail: 'Fin du bail',
  regularisation_charges: 'Régularisation des charges',
  assurance: "Justificatif d'assurance",
  anniversaire: 'Anniversaire du bail',
  revision_irl: 'Révision IRL',
};

const LIBELLES_ECHEANCE_STATUT = { a_venir: 'à venir', notifiee: 'rappel envoyé', traitee: 'traitée', ignoree: 'ignorée' };

async function charger() {
  const { bail, echeances } = await api('/api/bail');
  if (!bail) {
    document.getElementById('entete').replaceChildren(
      el('p', { texte: 'Aucun bail enregistré.' }),
      el('a', { classe: 'bouton principal', href: '/bail.html', texte: 'Saisir le bail' })
    );
    document.getElementById('appels').replaceChildren(el('p', { classe: 'doux', texte: '—' }));
    return;
  }
  const total = bail.loyer_hc + bail.provisions;
  document.getElementById('entete').replaceChildren(
    ...[
      el('div', { classe: 'ligne' },
        el('strong', { texte: `${bail.adresse || 'Adresse à compléter'}, ${bail.code_postal} ${bail.ville}` }),
        el('span', { classe: 'montant', texte: `${euros(total)} / mois` })
      ),
      el('p', { classe: 'doux', texte: `Loyer ${euros(bail.loyer_hc)} + provisions ${euros(bail.provisions)} — échéance le ${bail.jour_echeance} du mois` }),
      bail.locataire_email ? null : el('p', { classe: 'alerte', texte: 'Mail du locataire manquant : les envois sont bloqués.' }),
      bail.clause_revision ? null : el('p', { classe: 'doux', texte: 'Pas de clause de révision : aucune hausse de loyer possible pendant la vie du bail.' }),
    ].filter(Boolean)
  );

  const { appels } = await api('/api/appels');
  const utiles = appels.filter((a) => ['prepare', 'envoye', 'relance1', 'relance2', 'litige'].includes(a.statut));
  document.getElementById('appels').replaceChildren(
    ...(utiles.length
      ? utiles.map((appel) =>
          el('div', { classe: 'ligne' },
            el('span', {},
              el('strong', { texte: appel.periode }),
              ' ',
              el('span', { classe: `badge ${appel.statut}`, texte: LIBELLES_STATUT[appel.statut] || appel.statut }),
              el('span', { classe: 'doux', texte: ` échéance ${dateFr(appel.date_echeance)}` })
            ),
            el('span', { classe: 'rangee' },
              el('span', { classe: 'montant', texte: euros(appel.montant_total) }),
              appel.statut === 'prepare'
                ? el('button', {
                    classe: 'principal',
                    texte: 'Envoyer',
                    onclick: async (evenement) => {
                      evenement.target.disabled = true;
                      try {
                        const resultat = await api(`/api/appels/${appel.id}/envoyer`, { method: 'POST' });
                        message(resultat.reel
                          ? `Appel ${appel.periode} envoyé au locataire.`
                          : `Appel ${appel.periode} préparé en dry-run (SMTP non configuré), tracé au journal.`);
                        charger();
                      } catch (erreur) {
                        evenement.target.disabled = false;
                        message(erreur.message, true);
                      }
                    },
                  })
                : el('a', { classe: 'bouton', href: `/appel.html?id=${appel.id}`, texte: 'Ouvrir' })
            )
          )
        )
      : [el('p', { classe: 'doux', texte: 'Aucun appel en attente.' })])
  );

  document.getElementById('echeances').replaceChildren(
    ...echeances.map((echeance) =>
      el('div', { classe: 'ligne' },
        el('span', {},
          el('strong', { texte: dateFr(echeance.date_cible) }),
          el('span', { classe: 'doux', texte: ` ${LIBELLES_ECHEANCE[echeance.type] || echeance.type} — rappel ${dateFr(echeance.date_rappel)}` })
        ),
        el('span', { classe: `badge ${echeance.statut === 'notifiee' ? 'confirme' : ''}`, texte: LIBELLES_ECHEANCE_STATUT[echeance.statut] || echeance.statut })
      )
    )
  );
}

charger().catch((erreur) => { if (erreur.message !== 'session') message(erreur.message, true); });
