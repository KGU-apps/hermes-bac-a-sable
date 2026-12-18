// Confirmation par le locataire : page publique portée par le seul jeton.
// Aucune donnée du bail n'est exposée en dehors de l'appel visé.
import express from 'express';
import { confirmerAppel } from '../appel.js';
import { alerter } from '../notifier.js';
import { aujourdhuiCivil } from '../horloge.js';
import { limiter } from '../auth.js';
import { euros, dateFr } from '../format.js';
import { ErreurHttp } from '../erreurs.js';

function page({ titre, corps }) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${titre}</title>
<style>
  :root{color-scheme:light dark}
  body{margin:0;font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;background:#f6f6f4;color:#1b1b1a}
  main{max-width:34rem;margin:0 auto;padding:2rem 1.25rem}
  h1{font-size:1.35rem;margin:.2rem 0 1rem}
  .carte{background:#fff;border:1px solid #e2e1dc;border-radius:14px;padding:1.25rem}
  .ligne{display:flex;justify-content:space-between;gap:1rem;padding:.4rem 0;border-bottom:1px solid #f0efeb}
  .ligne:last-child{border-bottom:0}
  .total{font-weight:600}
  button{width:100%;margin-top:1.25rem;padding:.9rem;border:0;border-radius:10px;background:#1f5d3a;color:#fff;font-size:1rem}
  button:disabled{opacity:.6}
  .note{font-size:.85rem;color:#5d5c58;margin-top:1rem}
  @media (prefers-color-scheme:dark){body{background:#161614;color:#f2f1ed}.carte{background:#1f1f1d;border-color:#33332f}}
</style></head><body><main>${corps}</main></body></html>`;
}

function chargerParJeton(db, jeton) {
  const appel = db.prepare('SELECT * FROM appel WHERE jeton = ?').get(jeton);
  if (!appel) throw new ErreurHttp('Ce lien ne correspond à aucun appel.', 404);
  if (appel.jeton_expire_le && appel.jeton_expire_le < aujourdhuiCivil()) {
    throw new ErreurHttp('Ce lien a expiré : demandez un nouveau mail.', 410);
  }
  const bail = db.prepare('SELECT * FROM bail WHERE id = ?').get(appel.bail_id);
  return { appel, bail };
}

function vue(appel, bail, message = null) {
  const confirme = appel.statut === 'confirme';
  const corps = `
<h1>${confirme ? 'Règlement confirmé' : 'Appel de loyer'}</h1>
<div class="carte">
  <div class="ligne"><span>Période</span><strong>${appel.periode}</strong></div>
  <div class="ligne"><span>Échéance</span><span>${dateFr(appel.date_echeance)}</span></div>
  <div class="ligne"><span>Loyer</span><span>${euros(appel.montant_hc)}</span></div>
  <div class="ligne"><span>Provisions</span><span>${euros(appel.montant_charges)}</span></div>
  <div class="ligne total"><span>Total</span><span>${euros(appel.montant_total)}</span></div>
  ${confirme ? '' : '<button id="confirmer">Je confirme avoir réglé</button>'}
  <p class="note">${confirme
    ? `Confirmation enregistrée le ${appel.confirme_le ? dateFr(appel.confirme_le.slice(0, 10)) : '—'}. La quittance vous sera adressée.`
    : `Logement : ${bail.adresse ? `${bail.adresse}, ${bail.code_postal} ${bail.ville}` : 'non renseigné'}.`}</p>
  ${message ? `<p class="note">${message}</p>` : ''}
</div>
<script>
document.getElementById('confirmer')?.addEventListener('click', async (e) => {
  e.target.disabled = true;
  const r = await fetch(location.pathname, { method: 'POST', headers: { 'content-type': 'application/json' } });
  const data = await r.json().catch(() => ({}));
  if (r.ok) { location.reload(); } else { e.target.disabled = false; alert(data.erreur || 'Échec, réessayez.'); }
});
</script>`;
  return page({ titre: confirme ? 'Règlement confirmé' : 'Appel de loyer', corps });
}

export function routesConfirmation(db, config) {
  const route = express.Router();

  route.get('/:jeton', (req, res) => {
    const { appel, bail } = chargerParJeton(db, req.params.jeton);
    res.type('html').send(vue(appel, bail));
  });

  route.post('/:jeton', async (req, res) => {
    limiter(`c:${req.params.jeton}`, 10);
    const { appel } = chargerParJeton(db, req.params.jeton);
    const { appel: apres, idempotent } = confirmerAppel(db, appel, { canal: 'lien', acteur: 'locataire' });
    if (!idempotent) {
      await alerter(db, config, {
        action: 'confirmation_recue',
        message: `Le locataire a confirmé le règlement de l'appel ${apres.periode} (${euros(apres.montant_total)}).`,
        entite: 'appel',
        entiteId: apres.id,
      });
    }
    res.json({ statut: apres.statut, idempotent });
  });

  return route;
}
