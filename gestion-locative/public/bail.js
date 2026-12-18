// Formulaire de bail : lecture, édition, création. Montants saisis en centimes.
import { api, euros, message } from './commun.js';

const formulaire = document.getElementById('formulaire');
let existe = false;

function remplir(bail) {
  if (!bail) return;
  existe = true;
  for (const [cle, valeur] of Object.entries(bail)) {
    const champ = formulaire.elements[cle];
    if (!champ) continue;
    champ.value = valeur ?? '';
  }
  formulaire.elements.clause_revision.value = bail.clause_revision ? '1' : '0';
}

function majTotal() {
  const hc = Number(formulaire.elements.loyer_hc.value || 0);
  const charges = Number(formulaire.elements.provisions.value || 0);
  document.getElementById('total').textContent = `Total mensuel : ${euros(hc + charges)}`;
}

formulaire.addEventListener('input', majTotal);
formulaire.addEventListener('submit', async (evenement) => {
  evenement.preventDefault();
  const donnees = Object.fromEntries(new FormData(formulaire));
  donnees.clause_revision = donnees.clause_revision === '1';
  donnees.irl_valeur_reference = donnees.irl_valeur_reference ? Number(donnees.irl_valeur_reference) : null;
  try {
    await api('/api/bail', { method: existe ? 'PATCH' : 'POST', body: donnees });
    message('Bail enregistré, échéances recalculées.');
    existe = true;
  } catch (erreur) {
    if (erreur.message !== 'session') message(erreur.message, true);
  }
});

api('/api/bail')
  .then(({ bail }) => { remplir(bail); majTotal(); })
  .catch(() => {});
