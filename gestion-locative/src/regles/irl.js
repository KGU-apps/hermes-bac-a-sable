// Règles de droit et de calcul — centralisées, avec source et date de
// consultation (2026-12-18). Voir docs/SPECS.md §4.

// Source consultée le 2026-12-18 :
// - service-public F13723 / F1311, ANIL : révision du loyer en cours de bail.
// - service-public F929, ANIL : fin de bail meublé, congé du bailleur.
// - service-public F1168 : préavis du locataire (1 mois en meublé).
// - Décret n° 87-713 : régularisation annuelle des charges.
export const SOURCES = {
  revision: [
    'https://www.service-public.gouv.fr/particuliers/vosdroits/F13723',
    'https://www.service-public.gouv.fr/particuliers/vosdroits/F1311',
  ],
  conge: [
    'https://www.service-public.gouv.fr/particuliers/vosdroits/F929',
    'https://www.anil.org/votre-besoin/louer/type-de-location/location-meublee/fin-du-bail/',
  ],
  preavis_locataire: ['https://www.service-public.gouv.fr/particuliers/vosdroits/F1168'],
  charges: ['https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000357487/'],
};

// Plafond de révision = loyer HC × (IRL_N / IRL_signature), ratio à 4 décimales,
// résultat arrondi au centime. Renvoie null si un ingrédient manque.
export function plafondRevision({ loyerHc, irlReference, irlNouvelle }) {
  if (!loyerHc || !irlReference || !irlNouvelle) return null;
  const ratio = Math.round((irlNouvelle / irlReference) * 10000) / 10000;
  return Math.round(loyerHc * ratio);
}

// Garde-fous de révision (SPECS §4) : renvoie { ok, raison }.
// derniereRevision : AAAA-MM-JJ de la dernière révision appliquée, sinon null.
export function peutReviser({ bail, derniereRevision = null, aujourdhui }) {
  if (!bail.clause_revision) {
    return { ok: false, raison: 'Pas de clause de révision : aucune hausse possible.' };
  }
  if (!bail.irl_valeur_reference) {
    return { ok: false, raison: 'Indice IRL de référence absent du bail : révision bloquée.' };
  }
  if (derniereRevision) {
    const mois = Math.round(
      (new Date(aujourdhui) - new Date(derniereRevision)) / (30 * 86400000)
    );
    if (mois < 12) {
      return { ok: false, raison: 'Deuxième révision en moins de 12 mois : refusée.' };
    }
  }
  return { ok: true, raison: null };
}

// Zones encadrées (soulignement seulement en v1 — la vérification du loyer de
// référence majoré reste à la charge du bailleur). Préfixes de code postal.
const ZONES_ENCADREES = ['75', '93', '94', '92', '34', '33', '69', '59', '13', '06'];

export function estZoneEncadree(codePostal) {
  return ZONES_ENCADREES.includes(String(codePostal || '').slice(0, 2));
}

// Motifs valables d'un congé bailleur pour un bail meublé (F929).
export const MOTIFS_CONGE_BAILLEUR = [
  'vente (vente du logement)',
  'reprise_personnelle_ou_familiale',
  'motif_legitime_et_serieux',
];

// Préavis du locataire en meublé : 1 mois (F1168).
export const PREAVIS_LOCATAIRE_MOIS = 1;
