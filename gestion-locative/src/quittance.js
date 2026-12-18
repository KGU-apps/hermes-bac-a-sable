// Quittance PDF (SPECS §5.5) : générée sur appel confirmé, numérotée, jamais
// envoyée automatiquement. Mention « sous réserve d'encaissement effectif ».
import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { lireAppel } from './appel.js';
import { journaliser } from './db.js';
import { aujourdhuiCivil } from './horloge.js';
import { ErreurHttp } from './erreurs.js';
import { euros, dateFr } from './format.js';

export function dossierQuittances(dbChemin) {
  return path.join(path.dirname(path.resolve(dbChemin)), 'quittances');
}

function numero(appel) {
  return `Q-${appel.periode.replace('-', '')}-${String(appel.id).padStart(4, '0')}`;
}

// Retourne { chemin, numero } ; régénère si le PDF a disparu du disque.
export function genererQuittance(db, dbChemin, appelId) {
  const appel = lireAppel(db, appelId);
  if (appel.statut !== 'confirme') {
    throw new ErreurHttp('Quittance générée seulement sur un appel confirmé.', 409);
  }
  const bail = db.prepare('SELECT * FROM bail WHERE id = ?').get(appel.bail_id);
  const existante = db.prepare('SELECT * FROM quittance WHERE appel_id = ?').get(appel.id);
  if (existante && fs.existsSync(existante.chemin_pdf)) {
    return { chemin: existante.chemin_pdf, numero: existante.numero };
  }

  const dossier = dossierQuittances(dbChemin);
  fs.mkdirSync(dossier, { recursive: true });
  const ref = existante ? existante.numero : numero(appel);
  const chemin = path.join(dossier, `${ref}.pdf`);

  const doc = new PDFDocument({ size: 'A4', margin: 60 });
  const flux = fs.createWriteStream(chemin);
  doc.pipe(flux);
  doc.fontSize(18).text('Quittance de loyer', { align: 'center' });
  doc.moveDown();
  doc.fontSize(10).text(`Numéro : ${ref}`, { align: 'right' });
  doc.text(`Établie le : ${dateFr(aujourdhuiCivil())}`, { align: 'right' });
  doc.moveDown();
  doc.fontSize(11);
  doc.text('Bailleur : propriétaire du logement loué');
  doc.text(`Logement : ${bail.adresse}, ${bail.code_postal} ${bail.ville}`);
  doc.text(`Locataire : ${bail.locataire_nom || 'locataire'}`);
  doc.moveDown();
  doc.text(`Période : ${appel.periode} (échéance le ${dateFr(appel.date_echeance)})`);
  doc.moveDown();
  doc.text(`Loyer hors charges : ${euros(appel.montant_hc)}`);
  doc.text(`Provisions sur charges : ${euros(appel.montant_charges)}`);
  doc.moveDown();
  doc.fontSize(13).text(`Total : ${euros(appel.montant_total)}`);
  doc.moveDown(2);
  doc.fontSize(9).text(
    'Quittance valant reçu, sous réserve d\'encaissement effectif. Les provisions sur charges sont régularisées annuellement.',
    { align: 'justify' }
  );
  doc.end();

  if (existante) {
    db.prepare('UPDATE quittance SET date_generation = ?, chemin_pdf = ? WHERE id = ?')
      .run(aujourdhuiCivil(), chemin, existante.id);
  } else {
    db.prepare('INSERT INTO quittance (appel_id, numero, date_generation, chemin_pdf) VALUES (?, ?, ?, ?)')
      .run(appel.id, ref, aujourdhuiCivil(), chemin);
  }
  journaliser(db, {
    acteur: 'systeme', action: 'quittance_generee', entite: 'appel', entiteId: appel.id,
    detail: { numero: ref },
  });
  return { chemin, numero: ref };
}
