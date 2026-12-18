// Construction et envoi du mail d'appel de loyer.
// Transport réel si SMTP configuré, sinon transport JSON : le mail est écrit
// au journal et renvoyé, rien ne part (mode dry-run).
import nodemailer from 'nodemailer';
import { lireAppel, transitionnerStatut } from './appel.js';
import { journaliser } from './db.js';
import { maintenantIso } from './horloge.js';
import { ErreurHttp } from './erreurs.js';
import { euros, dateFr, echeanceFr } from './format.js';

export function creerTransport(config) {
  if (!config.smtp.host) {
    return { transport: nodemailer.createTransport({ jsonTransport: true }), reel: false };
  }
  const transport = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });
  return { transport, reel: true };
}

// Lien de confirmation : jeton opaque, un seul usage, expiration 60 jours.
export function lienConfirmation(config, appel) {
  return `${config.baseUrl}/c/${appel.jeton}`;
}

export function construireMail(config, appel, bail) {
  const lien = lienConfirmation(config, appel);
  const sujet = `Appel de loyer ${appel.periode} — ${bail.adresse}`;
  const lignes = [
    `Bonjour${bail.locataire_nom ? ' ' + bail.locataire_nom : ''},`,
    '',
    `Voici l'appel de fonds pour la période ${appel.periode} :`,
    `  Loyer hors charges : ${euros(appel.montant_hc)}`,
    `  Provisions sur charges : ${euros(appel.montant_charges)}`,
    `  Total à régler : ${euros(appel.montant_total)}`,
    '',
    `Échéance : ${echeanceFr(appel.date_echeance)}.`,
    '',
    'Merci de confirmer le règlement depuis ce lien (valable une fois) :',
    lien,
    '',
    'Une quittance vous sera adressée après confirmation.',
    '',
    'Bien cordialement,',
  ];
  const texte = lignes.join('\n');
  const html = `<p>Bonjour${bail.locataire_nom ? ' ' + bail.locataire_nom : ''},</p>
<p>Voici l'appel de fonds pour la période <strong>${appel.periode}</strong> :</p>
<ul>
  <li>Loyer hors charges : ${euros(appel.montant_hc)}</li>
  <li>Provisions sur charges : ${euros(appel.montant_charges)}</li>
  <li><strong>Total à régler : ${euros(appel.montant_total)}</strong></li>
</ul>
<p>Échéance : ${echeanceFr(appel.date_echeance)}.</p>
<p><a href="${lien}">Je confirme avoir réglé</a> (lien à usage unique).</p>
<p>Une quittance vous sera adressée après confirmation.</p>`;
  return { sujet, texte, html };
}

// Envoie l'appel et le passe à `envoye`. Refuse si le bail est clos ou
// l'appel déjà confirmé/annulé (TECH.md, règles métier).
export async function envoyerAppel(db, config, transport, appelId, acteur = 'bailleur') {
  const appel = lireAppel(db, appelId);
  const bail = db.prepare('SELECT * FROM bail WHERE id = ?').get(appel.bail_id);
  if (!bail) throw new ErreurHttp('Bail introuvable.', 404);
  if (bail.statut === 'clos') throw new ErreurHttp('Bail clos : envoi bloqué.', 409);
  if (appel.statut === 'confirme') throw new ErreurHttp('Appel déjà confirmé : envoi inutile.', 409);
  if (appel.statut === 'annule') throw new ErreurHttp('Appel annulé : envoi impossible.', 409);
  if (!bail.locataire_email) throw new ErreurHttp("Mail du locataire absent : renseignez-le d'abord.", 409);
  if (!appel.jeton || !appel.jeton_expire_le) throw new ErreurHttp('Jeton de confirmation manquant.', 409);

  const mail = construireMail(config, appel, bail);
  const info = await transport.transport.sendMail({
    from: config.expediteur,
    to: bail.locataire_email,
    replyTo: config.emailBailleur || undefined,
    subject: mail.sujet,
    text: mail.texte,
    html: mail.html,
  });

  const identifiant = info.messageId || null;
  const misAjour = transitionnerStatut(db, appel, 'envoye', {
    envoye_le: maintenantIso(),
    email_message_id: identifiant,
  });
  journaliser(db, {
    acteur,
    action: transport.reel ? 'appel_envoye' : 'appel_envoye_dry_run',
    entite: 'appel',
    entiteId: appel.id,
    detail: { periode: appel.periode, message_id: identifiant, sujet: mail.sujet, texte: transport.reel ? undefined : mail.texte },
  });
  return { appel: misAjour, reel: transport.reel, sujet: mail.sujet };
}
