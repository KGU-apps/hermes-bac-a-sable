// Fiche appel : détail, chronologie, actions (envoyer, confirmer, annuler, quittance).
import { api, el, euros, dateFr, message } from './commun.js';

const id = new URLSearchParams(location.search).get('id');

async function charger() {
  const { appel, relances, quittance, journal } = await api(`/api/appels/${id}`);
  document.getElementById('titre').textContent = `Appel ${appel.periode}`;
  document.getElementById('detail').replaceChildren(
    el('div', { classe: 'ligne' }, el('span', { texte: 'Statut' }), el('span', { classe: 'badge', texte: appel.statut })),
    el('div', { classe: 'ligne' }, el('span', { texte: 'Échéance' }), el('span', { texte: dateFr(appel.date_echeance) })),
    el('div', { classe: 'ligne' }, el('span', { texte: 'Loyer' }), el('span', { classe: 'montant', texte: euros(appel.montant_hc) })),
    el('div', { classe: 'ligne' }, el('span', { texte: 'Provisions' }), el('span', { classe: 'montant', texte: euros(appel.montant_charges) })),
    el('div', { classe: 'ligne' }, el('strong', { texte: 'Total' }), el('strong', { classe: 'montant', texte: euros(appel.montant_total) }))
  );

  const evenements = journal.map((entree) =>
    el('div', { classe: 'ligne' },
      el('span', { classe: 'doux', texte: `${entree.at.slice(0, 16).replace('T', ' ')} — ${entree.action} (${entree.acteur})` })
    )
  );
  for (const relance of relances) {
    evenements.push(el('div', { classe: 'ligne' }, el('span', { classe: 'doux', texte: `Relance ${relance.niveau} le ${relance.date_envoi.slice(0, 16).replace('T', ' ')}` })));
  }
  document.getElementById('chronologie').replaceChildren(...(evenements.length ? evenements : [el('p', { classe: 'doux', texte: 'Rien pour l’instant.' })]));

  const actions = [];
  if (['prepare', 'envoye', 'relance1', 'relance2', 'litige'].includes(appel.statut)) {
    actions.push(el('button', {
      classe: 'principal',
      texte: appel.statut === 'prepare' ? 'Envoyer au locataire' : 'Renvoyer',
      onclick: async (evenement) => {
        evenement.target.disabled = true;
        try {
          const resultat = await api(`/api/appels/${appel.id}/envoyer`, { method: 'POST' });
          message(resultat.reel ? 'Envoyé.' : 'Préparé en dry-run (SMTP non configuré), tracé au journal.');
          charger();
        } catch (erreur) { evenement.target.disabled = false; message(erreur.message, true); }
      },
    }));
  }
  if (appel.statut !== 'confirme' && appel.statut !== 'annule') {
    actions.push(el('button', {
      texte: 'Confirmer manuellement',
      onclick: async () => {
        try { await api(`/api/appels/${appel.id}/confirmer-manuel`, { method: 'POST', body: {} }); charger(); }
        catch (erreur) { message(erreur.message, true); }
      },
    }));
  }
  if (appel.statut === 'confirme') {
    actions.push(el('a', { classe: 'bouton principal', href: `/api/appels/${appel.id}/quittance.pdf`, texte: 'Quittance PDF' }));
  }
  if (appel.statut !== 'confirme' && appel.statut !== 'annule') {
    actions.push(el('button', {
      texte: 'Annuler',
      onclick: async () => {
        const motif = prompt('Motif d’annulation :');
        if (!motif) return;
        try { await api(`/api/appels/${appel.id}/annuler`, { method: 'POST', body: { motif } }); charger(); }
        catch (erreur) { message(erreur.message, true); }
      },
    }));
  }
  document.getElementById('actions').replaceChildren(...actions);
}

charger().catch((erreur) => { if (erreur.message !== 'session') message(erreur.message, true); });
