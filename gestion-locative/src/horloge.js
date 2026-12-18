// Horloge injectable : figée en test (figerHorloge), temps réel sinon.
let figee = null;

export function maintenant() {
  return figee ? new Date(figee.getTime()) : new Date();
}

export function figerHorloge(valeur) {
  figee = valeur instanceof Date ? new Date(valeur.getTime()) : new Date(valeur);
}

export function reprendreHorloge() {
  figee = null;
}

// Horodatage ISO 8601 UTC à la seconde : AAAA-MM-JJTHH:MM:SSZ
export function maintenantIso() {
  return maintenant().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

// Date civile UTC du moment : AAAA-MM-JJ
export function aujourdhuiCivil() {
  return maintenant().toISOString().slice(0, 10);
}
