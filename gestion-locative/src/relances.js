// Relances : J+3 et J+7 sans confirmation, puis litige à J+10 avec alerte.
// Les niveaux sont figés ici (TECH.md : pas de table de règles).
import { lireAppel, transitionnerStatut } from './appel.js';
import { journaliser } from './db.js';
import { aujourdhuiCivil, maintenantIso } from './horloge.js';
import { differenceJours } from './dates.js';
import { construireMail, lienConfirmation } from './envoi.js';
import { alerter } from './notifier.js';
import { euros, echeanceFr } from './format.js';

export const DELAIS = { relance1: 3, relance2: 7, litige: 10 };

function idempotence(statut, jours) {
  if (['envoye', 'relance1', 'relance2'].includes(statut) && jours >= DELAIS.litige) return 'litige';
  if (statut === 'envoye' && jours >= DELAIS.relance1) return 'relance1';
  if (statut === 'relance1' && jours >= DELAIS.relance2) return 'relance2';
  return null;
}

export function construireRelance(config, appel, bail, niveau) {
  const lien = lienConfirmation(config, appel);
  const rappel = niveau === 1 ? 'premier rappel' : 'second et dernier rappel';
  const sujet = `Rappel (${rappel}) — appel de loyer ${appel.periode}`;
  const texte = [
    `Bonjour${bail.locataire_nom ? ' ' + bail.locataire_nom : ''},`,
    '',
    `L'appel de fonds de ${euros(appel.montant_total)} pour la période ${appel.periode}`,
    `(échéance le ${echeanceFr(appel.date_echeance)}) n'est pas encore confirmé.`,
    '',
    'Merci de le confirmer ici :',
    lien,
    '',
    "Si vous avez déjà réglé, la confirmation prend un clic et évite un litige.",
  ].join('\n');
  const html = `<p>Bonjour${bail.locataire_nom ? ' ' + bail.locataire_nom : ''},</p>
<p>L'appel de fonds de <strong>${euros(appel.montant_total)}</strong> pour la période
<strong>${appel.periode}</strong> (échéance le ${echeanceFr(appel.date_echeance)}) n'est pas encore confirmé.</p>
<p><a href="${lien}">Confirmer le règlement</a> (lien à usage unique).</p>
<p>Si vous avez déjà réglé, la confirmation prend un clic et évite un litige.</p>`;
  return { sujet, texte, html };
}

async function envoyerRelance(db, config, transport, appel, bail, niveau) {
  const mail = construireRelance(config, appel, bail, niveau);
  const info = await transport.transport.sendMail({
    from: config.expediteur,
    to: bail.locataire_email,
    replyTo: config.emailBailleur || undefined,
    subject: mail.sujet,
    text: mail.texte,
    html: mail.html,
  });
  const statut = niveau === 1 ? 'relance1' : 'relance2';
  const colonne = niveau === 1 ? 'relance1_le' : 'relance2_le';
  const misAjour = transitionnerStatut(db, appel, statut, {
    [colonne]: maintenantIso(),
    email_message_id: info.messageId || appel.email_message_id,
  });
  db.prepare('INSERT INTO relance (appel_id, niveau, date_envoi, email_message_id) VALUES (?, ?, ?, ?)')
    .run(appel.id, niveau, maintenantIso(), info.messageId || null);
  journaliser(db, {
    acteur: 'systeme', action: 'relance_envoyee', entite: 'appel', entiteId: appel.id,
    detail: { niveau, periode: appel.periode },
  });
  return misAjour;
}

// Tourne une fois par jour : relance puis litige, idempotent sur la journée.
export async function controleQuotidien(db, config, transport) {
  const aujourdhui = aujourdhuiCivil();
  const suivis = db
    .prepare("SELECT * FROM appel WHERE statut IN ('envoye', 'relance1', 'relance2')")
    .all();
  const resultats = [];
  for (const appel of suivis) {
    const jours = differenceJours(appel.date_echeance, aujourdhui);
    const cible = idempotence(appel.statut, jours);
    const bail = db.prepare('SELECT * FROM bail WHERE id = ?').get(appel.bail_id);
    if (!cible || !bail) continue;

    if (cible === 'litige') {
      const misAjour = transitionnerStatut(db, appel, 'litige', { litige_le: maintenantIso() });
      journaliser(db, {
        acteur: 'systeme', action: 'appel_en_litige', entite: 'appel', entiteId: appel.id,
        detail: { periode: appel.periode, jours },
      });
      await alerter(db, config, {
        action: 'alerte_litige',
        message: `Litige : appel ${appel.periode} (${euros(appel.montant_total)}) non confirmé ${jours} jours après échéance.`,
        entite: 'appel',
        entiteId: appel.id,
      });
      resultats.push({ id: appel.id, statut: 'litige' });
      continue;
    }

    try {
      const misAjour = await envoyerRelance(db, config, transport, appel, bail, cible === 'relance1' ? 1 : 2);
      resultats.push({ id: appel.id, statut: misAjour.statut });
    } catch (erreur) {
      journaliser(db, {
        acteur: 'systeme', action: 'relance_echec', entite: 'appel', entiteId: appel.id,
        detail: { erreur: String(erreur.message) },
      });
      resultats.push({ id: appel.id, statut: appel.statut, erreur: erreur.message });
    }
  }
  return resultats;
}
