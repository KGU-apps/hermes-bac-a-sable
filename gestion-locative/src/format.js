// Formatage à la française : montants en centimes -> « 1 420,00 € ».
const NF = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function euros(centimes) {
  return `${NF.format(Number(centimes) / 100)} €`;
}

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];

// AAAA-MM-JJ -> « jeudi 3 décembre 2026 » (calcul UTC, jamais de décalage).
export function dateFr(dateCivil) {
  if (!dateCivil) return '';
  const [a, m, j] = dateCivil.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1, j));
  return `${JOURS[d.getUTCDay()]} ${j} ${MOIS[m - 1]} ${a}`;
}

// « le 3 décembre 2026 » : tournure pour une phrase.
export function echeanceFr(dateCivil) {
  if (!dateCivil) return '';
  const [a, m, j] = dateCivil.split('-').map(Number);
  return `${j} ${MOIS[m - 1]} ${a}`;
}
