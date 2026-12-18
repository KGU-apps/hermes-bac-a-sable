// Appels de loyer : création, montant figé, machine à états.
// Règle d'or (SPECS §3) : montant, période et échéance sont recopiés dans
// l'appel à la création et ne dépendent plus du bail ensuite.
import { nanoid } from 'nanoid';
import { ajouterJours, differenceJours, jourEcheance, periodeDe } from './dates.js';
import { maintenantIso, aujourdhuiCivil } from './horloge.js';
import { journaliser } from './db.js';
import { ErreurHttp } from './erreurs.js';

// Table des transitions légales ; toute transition illégale lève une erreur.
export const TRANSITIONS = {
  prepare: ['envoye', 'annule'],
  envoye: ['relance1', 'relance2', 'litige', 'confirme', 'annule'],
  relance1: ['relance2', 'litige', 'confirme', 'annule'],
  relance2: ['litige', 'confirme', 'annule'],
  litige: ['confirme', 'annule'],
  confirme: [], // terminal : réouverture manuelle tracée au journal, hors v1
  annule: [],
};

export function peutTransiter(de, vers) {
  return (TRANSITIONS[de] || []).includes(vers);
}

// Montant de l'appel = loyer HC + provisions du bail, en centimes entiers.
// Jamais recalculé depuis une saisie libre.
export function calculerMontantAppel(bail) {
  const hc = Math.round(Number(bail.loyer_hc));
  const charges = Math.round(Number(bail.provisions));
  if (!Number.isFinite(hc) || !Number.isFinite(charges) || hc < 0 || charges < 0) {
    throw new ErreurHttp('Montants du bail invalides.');
  }
  return { hc, charges, total: hc + charges };
}

export function lireAppel(db, id) {
  const appel = db.prepare('SELECT * FROM appel WHERE id = ?').get(id);
  if (!appel) throw new ErreurHttp('Appel introuvable.', 404);
  return appel;
}

// Crée l'appel d'une période ; idempotent (double clic / double exécution).
export function creerAppel(db, bail, periode) {
  if (!/^\d{4}-\d{2}$/.test(periode)) throw new ErreurHttp(`Période invalide : ${periode}`);
  const existant = db
    .prepare('SELECT * FROM appel WHERE bail_id = ? AND periode = ?')
    .get(bail.id, periode);
  if (existant) return { appel: existant, cree: false };

  const montant = calculerMontantAppel(bail);
  const dateEcheance = jourEcheance(periode, bail.jour_echeance);
  const jeton = nanoid(32);
  const jetonExpire = ajouterJours(aujourdhuiCivil(), 60);
  const maintenant = maintenantIso();
  const libelle = `Loyer et charges — ${periode}`;

  db.prepare(
    `INSERT INTO appel (bail_id, periode, date_echeance, montant_hc, montant_charges,
       montant_total, libelle, statut, prepare_le, jeton, jeton_expire_le, mode, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'prepare', ?, ?, ?, 'assiste', ?, ?)`
  ).run(
    bail.id, periode, dateEcheance, montant.hc, montant.charges, montant.total,
    libelle, maintenant, jeton, jetonExpire, maintenant, maintenant
  );

  const appel = db
    .prepare('SELECT * FROM appel WHERE bail_id = ? AND periode = ?')
    .get(bail.id, periode);
  journaliser(db, {
    acteur: 'systeme', action: 'appel_cree', entite: 'appel', entiteId: appel.id,
    detail: { periode, montant_total: montant.total },
  });
  return { appel, cree: true };
}

// Crée les appels dus : J-3 avant l'échéance, rattrapage des échus inclus.
export function genererAppelsDus(db) {
  const aujourdhui = aujourdhuiCivil();
  const bails = db.prepare(`SELECT * FROM bail WHERE statut IN ('actif', 'preavis')`).all();
  const cres = [];
  for (const bail of bails) {
    const premierePeriode = periodeDe(bail.debut);
    const dernierePeriode = periodeDe(ajouterJours(bail.fin, -1));
    let periode = premierePeriode;
    while (periode <= dernierePeriode) {
      const echeance = jourEcheance(periode, bail.jour_echeance);
      if (differenceJours(aujourdhui, echeance) <= 3) {
        const { appel, cree } = creerAppel(db, bail, periode);
        if (cree) cres.push(appel);
      }
      periode = periodeSuivanteLocale(periode);
    }
  }
  return cres;
}

function periodeSuivanteLocale(periode) {
  const [a, m] = periode.split('-').map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
}

export function transitionnerStatut(db, appel, nouveau, extra = {}) {
  if (!peutTransiter(appel.statut, nouveau)) {
    throw new ErreurHttp(
      `Transition interdite : ${appel.statut} → ${nouveau}.`, 409
    );
  }
  const champs = ['statut = ?', 'updated_at = ?'];
  const valeurs = [nouveau, maintenantIso()];
  for (const [colonne, valeur] of Object.entries(extra)) {
    champs.push(`${colonne} = ?`);
    valeurs.push(valeur);
  }
  valeurs.push(appel.id);
  db.prepare(`UPDATE appel SET ${champs.join(', ')} WHERE id = ?`).run(...valeurs);
  return db.prepare('SELECT * FROM appel WHERE id = ?').get(appel.id);
}

// Confirmation idempotente : un second appel sur un appel déjà confirmé
// renvoie le même état sans doublon.
export function confirmerAppel(db, appel, { canal, acteur = 'locataire' }) {
  if (appel.statut === 'confirme') {
    return { appel, idempotent: true };
  }
  const misAjour = transitionnerStatut(db, appel, 'confirme', {
    confirme_le: maintenantIso(),
    canal_confirmation: canal,
  });
  journaliser(db, {
    acteur, action: 'appel_confirme', entite: 'appel', entiteId: appel.id,
    detail: { canal, periode: appel.periode, idempotent: false },
  });
  return { appel: misAjour, idempotent: false };
}
