// Validation et normalisation du bail : tout est ramené en centimes entiers,
// dates civiles validées, zone tendue déduite du code postal.
import { differenceJours } from './dates.js';
import { estZoneEncadree } from './regles/irl.js';
import { ErreurHttp } from './erreurs.js';

const CHAMPS_TEXTE = ['locataire_nom', 'locataire_email', 'adresse', 'code_postal', 'ville'];

function entier(valeur, nom) {
  const n = Number(valeur);
  if (!Number.isInteger(n) || n < 0) throw new ErreurHttp(`${nom} : entier positif attendu (centimes).`);
  return n;
}

function dateValide(valeur, nom) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(valeur))) throw new ErreurHttp(`${nom} : date AAAA-MM-JJ attendue.`);
  const [a, m, j] = String(valeur).split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1, j));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j) {
    throw new ErreurHttp(`${nom} : date inexistante.`);
  }
  return String(valeur);
}

export function validerBail(corps, { partiel = false } = {}) {
  const sortie = {};
  for (const champ of CHAMPS_TEXTE) {
    if (corps[champ] === undefined) {
      if (!partiel) sortie[champ] = '';
      continue;
    }
    sortie[champ] = String(corps[champ]).trim();
  }
  if (sortie.locataire_email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(sortie.locataire_email)) {
    throw new ErreurHttp('Mail du locataire invalide.');
  }
  if (sortie.code_postal && !/^\d{5}$/.test(sortie.code_postal)) throw new ErreurHttp('Code postal à 5 chiffres attendu.');

  sortie.debut = dateValide(corps.debut, 'debut');
  sortie.fin = dateValide(corps.fin, 'fin');
  const jours = differenceJours(sortie.debut, sortie.fin);
  if (jours <= 0) throw new ErreurHttp('La fin doit être postérieure au début.');
  sortie.duree_mois = Math.round(jours / 30.44);

  sortie.loyer_hc = entier(corps.loyer_hc, 'loyer_hc');
  sortie.provisions = entier(corps.provisions ?? 0, 'provisions');
  sortie.depot = entier(corps.depot ?? 0, 'depot');
  const jour = Number(corps.jour_echeance);
  if (!Number.isInteger(jour) || jour < 1 || jour > 31) throw new ErreurHttp("jour_echeance : 1 à 31 attendu.");
  sortie.jour_echeance = jour;

  sortie.clause_revision = corps.clause_revision ? 1 : 0;
  sortie.trimestre_irl = corps.trimestre_irl ? String(corps.trimestre_irl) : null;
  sortie.irl_valeur_reference = corps.irl_valeur_reference === null || corps.irl_valeur_reference === undefined
    ? null
    : Number(corps.irl_valeur_reference);
  if (sortie.clause_revision && !sortie.irl_valeur_reference) {
    throw new ErreurHttp('Clause de révision sans indice IRL de référence : renseignez irl_valeur_reference.');
  }
  sortie.zone_tendue = estZoneEncadree(sortie.code_postal) ? 1 : 0;
  return sortie;
}

export function montantTotal(bail) {
  return Number(bail.loyer_hc) + Number(bail.provisions);
}
