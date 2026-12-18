// Dates civiles AAAA-MM-JJ, toute l'arithmétique en UTC :
// pas de décalage fuseau ni de bugs de mois courts / changement d'heure.

export function analyser(dateCivil) {
  const [a, m, j] = dateCivil.split('-').map(Number);
  return Date.UTC(a, m - 1, j);
}

export function formater(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function ajouterJours(dateCivil, n) {
  return formater(analyser(dateCivil) + n * 86400000);
}

// Ajoute des mois en ramenant au dernier jour si le mois est plus court
// (2026-01-31 + 1 mois -> 2026-02-28, 2024-01-31 + 1 mois -> 2024-02-29).
export function ajouterMois(dateCivil, n) {
  const d = new Date(analyser(dateCivil));
  const jour = d.getUTCDate();
  const annee = d.getUTCFullYear();
  const moisCible = d.getUTCMonth() + n;
  const dernierDuMoisCible = new Date(Date.UTC(annee, moisCible + 1, 0)).getUTCDate();
  return formater(Date.UTC(annee, moisCible, Math.min(jour, dernierDuMoisCible)));
}

export function ajouterAnnees(dateCivil, n) {
  return ajouterMois(dateCivil, n * 12);
}

// Nombre de jours de a jusqu'à b (b - a), négatif si b < a.
export function differenceJours(a, b) {
  return Math.round((analyser(b) - analyser(a)) / 86400000);
}

// Période d'une date civile : AAAA-MM
export function periodeDe(dateCivil) {
  return dateCivil.slice(0, 7);
}

// Période suivante : '2026-12' -> '2027-01'
export function periodeSuivante(periode) {
  const [a, m] = periode.split('-').map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
}

// Jour d'échéance d'une période AAAA-MM, ramené au dernier jour du mois
// si le jour demandé dépasse (31 en février -> 28 ou 29).
export function jourEcheance(periode, jour) {
  const [a, m] = periode.split('-').map(Number);
  const dernier = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return formater(Date.UTC(a, m - 1, Math.min(jour, dernier)));
}
