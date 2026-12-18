// Appels réseau communs + formatage, partagés par les vues.
export const euros = (centimes) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(centimes) / 100);

export const dateFr = (iso) => {
  if (!iso) return '';
  const [a, m, j] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, j)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};

export async function api(chemin, options = {}) {
  const reponse = await fetch(chemin, {
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (reponse.status === 401) {
    afficherConnexion();
    throw new Error('session');
  }
  const donnees = await reponse.json().catch(() => ({}));
  if (!reponse.ok) throw new Error(donnees.erreur || `Échec (${reponse.status})`);
  return donnees;
}

export function el(balise, attributs = {}, ...enfants) {
  const noeud = document.createElement(balise);
  for (const [cle, valeur] of Object.entries(attributs)) {
    if (cle === 'classe') noeud.className = valeur;
    else if (cle === 'texte') noeud.textContent = valeur;
    else if (cle.startsWith('on')) noeud.addEventListener(cle.slice(2), valeur);
    else noeud.setAttribute(cle, valeur);
  }
  noeud.append(...enfants.filter(Boolean));
  return noeud;
}

export function message(texte, alerte = false) {
  const zone = document.getElementById('messages');
  if (!zone) return;
  zone.replaceChildren(el('div', { classe: alerte ? 'carte alerte' : 'carte', texte }));
}

export function afficherConnexion() {
  const zone = document.getElementById('connexion');
  if (!zone || zone.dataset.ouvert) return;
  zone.dataset.ouvert = '1';
  zone.hidden = false;
  zone.replaceChildren(
    el('form', {
      onsubmit: async (evenement) => {
        evenement.preventDefault();
        try {
          const email = new FormData(evenement.target).get('email');
          await api('/api/auth/demande', { method: 'POST', body: { email } });
          message('Lien de connexion envoyé par mail (15 minutes).');
        } catch (erreur) {
          message(erreur.message, true);
        }
      },
    },
      el('label', {}, 'Adresse du bailleur', el('input', { name: 'email', type: 'email', required: 'required' })),
      el('button', { classe: 'principal', type: 'submit', texte: 'Recevoir un lien de connexion' })
    )
  );
}
