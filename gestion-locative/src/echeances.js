// Échéances du bail : génération à partir des paramètres, rappels dus.
import { ajouterJours, ajouterMois } from './dates.js';
import { aujourdhuiCivil, maintenantIso } from './horloge.js';
import { journaliser } from './db.js';
import { alerter } from './notifier.js';
import { dateFr } from './format.js';
import { ErreurHttp } from './erreurs.js';

export const STATUTS_ECHEANCE = ['a_venir', 'notifiee', 'traitee', 'ignoree'];

// Chaque type d'échéance : date cible dérivée du bail + délai de rappel.
// Sources et motifs : SPECS §4 et regles/irl.js.
export function planEcheances(bail) {
  const plan = [
    { type: 'conge_bailleur', date: ajouterMois(bail.fin, -3), rappel: 120,
      payload: { preavis_mois: 3, consequence: 'Sans congé au plus tard à cette date, le bail est reconduit.' } },
    { type: 'fin_bail', date: bail.fin, rappel: 90, payload: { reconduction_tacite: true } },
    { type: 'regularisation_charges', date: ajouterMois(bail.fin, -1), rappel: 15,
      payload: { motif: 'Régularisation annuelle des charges, justificatifs à produire.' } },
    { type: 'assurance', date: ajouterMois(bail.debut, 12), rappel: 30,
      payload: { motif: "Justificatif d'assurance du locataire." } },
    { type: 'anniversaire', date: bail.fin, rappel: 60,
      payload: { revision_active: Boolean(bail.clause_revision) } },
  ];
  if (bail.clause_revision) {
    plan.push({ type: 'revision_irl', date: bail.fin, rappel: 60,
      payload: { plafond: 'Voir plafond calculé au moment du rappel.' } });
  }
  return plan;
}

// Recalcule le plan : les échéances déjà pointées (`traitee`, `ignoree`)
// sont conservées, les manquantes sont créées, sans doublon.
export function genererEcheances(db, bail) {
  const creees = [];
  const inserer = db.prepare(
    `INSERT INTO echeance (bail_id, type, date_cible, date_rappel, statut, payload, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'a_venir', ?, ?, ?)
     ON CONFLICT (bail_id, type, date_cible) DO NOTHING`
  );
  const maintenant = maintenantIso();
  for (const item of planEcheances(bail)) {
    const dateRappel = ajouterJours(item.date, -item.rappel);
    const info = inserer.run(bail.id, item.type, item.date, dateRappel, JSON.stringify(item.payload), maintenant, maintenant);
    if (info.changes) creees.push({ type: item.type, date_cible: item.date, date_rappel: dateRappel });
  }
  journaliser(db, {
    acteur: 'systeme', action: 'echeances_recalculees', entite: 'bail', entiteId: bail.id,
    detail: { creees },
  });
  return creees;
}

export function listerEcheances(db, bailId) {
  return db.prepare('SELECT * FROM echeance WHERE bail_id = ? ORDER BY date_cible ASC').all(bailId);
}

const LIBELLES = {
  conge_bailleur: "Fenêtre d'envoi du congé bailleur (préavis 3 mois)",
  fin_bail: 'Fin du bail',
  regularisation_charges: 'Régularisation annuelle des charges',
  assurance: "Justificatif d'assurance du locataire",
  anniversaire: 'Anniversaire du bail — révision du loyer',
  revision_irl: 'Révision annuelle du loyer (IRL)',
};

// Notifie les rappels échus : passage en `notifiee`, une seule fois.
export async function notifierEcheancesDues(db, config) {
  const aujourdhui = aujourdhuiCivil();
  const dues = db
    .prepare("SELECT * FROM echeance WHERE statut = 'a_venir' AND date_rappel <= ?")
    .all(aujourdhui);
  for (const echeance of dues) {
    db.prepare("UPDATE echeance SET statut = 'notifiee', updated_at = ? WHERE id = ?")
      .run(maintenantIso(), echeance.id);
    const bail = db.prepare('SELECT * FROM bail WHERE id = ?').get(echeance.bail_id);
    const complement = echeance.type === 'anniversaire' && bail && !bail.clause_revision
      ? '\nPas de clause de révision : aucune hausse possible, à inscrire au prochain bail.'
      : '';
    await alerter(db, config, {
      action: 'echeance_notifiee',
      message: `Échéance ${echeance.type} le ${dateFr(echeance.date_cible)} — ${LIBELLES[echeance.type] || echeance.type}.${complement}`,
      entite: 'echeance',
      entiteId: echeance.id,
      detail: { type: echeance.type, date_cible: echeance.date_cible },
    });
  }
  return dues.length;
}

export function majEcheance(db, id, { statut, notes }) {
  const echeance = db.prepare('SELECT * FROM echeance WHERE id = ?').get(id);
  if (!echeance) throw new ErreurHttp('Échéance introuvable.', 404);
  if (statut && !STATUTS_ECHEANCE.includes(statut)) throw new ErreurHttp(`Statut d'échéance inconnu : ${statut}`);
  const nouveau = statut || echeance.statut;
  db.prepare('UPDATE echeance SET statut = ?, notes = ?, updated_at = ? WHERE id = ?')
    .run(nouveau, notes ?? echeance.notes, maintenantIso(), id);
  journaliser(db, {
    acteur: 'bailleur', action: 'echeance_maj', entite: 'echeance', entiteId: id,
    detail: { de: echeance.statut, vers: nouveau },
  });
  return db.prepare('SELECT * FROM echeance WHERE id = ?').get(id);
}
