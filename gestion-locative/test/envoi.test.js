import { describe, it, expect, afterEach } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import { creerContexte, session } from './helpers.js';
import { creerAppel } from '../src/appel.js';
import { creerTransport } from '../src/envoi.js';

describe('transport', () => {
  it('renvoie toujours un couple { transport, reel }', () => {
    const paquet = creerTransport({ smtp: { host: '', port: 587, user: '', pass: '' } });
    expect(paquet.reel).toBe(false);
    expect(typeof paquet.transport.sendMail).toBe('function');
  });
});

let ctx;
afterEach(() => ctx?.fermer());

async function preparerAppel() {
  const { appel } = creerAppel(ctx.db, ctx.bail, '2026-12');
  return appel;
}

describe('envoi des appels', () => {
  it('envoie en dry-run quand aucun SMTP n’est configuré et trace le mail', async () => {
    ctx = creerContexte();
    const { cookie } = await session(request, ctx);
    const appel = await preparerAppel();
    const reponse = await request(ctx.app).post(`/api/appels/${appel.id}/envoyer`).set('Cookie', cookie).expect(200);
    expect(reponse.body.reel).toBe(false);
    expect(reponse.body.appel.statut).toBe('envoye');
    expect(reponse.body.appel.envoye_le).toBeTruthy();
    const entree = ctx.db.prepare("SELECT * FROM journal WHERE action = 'appel_envoye_dry_run'").get();
    expect(entree).toBeTruthy();
    expect(JSON.parse(entree.detail).texte).toMatch(/420,00/);
  });

  it('bloque l’envoi si le bail est clos', async () => {
    ctx = creerContexte();
    const { cookie } = await session(request, ctx);
    const appel = await preparerAppel();
    ctx.db.prepare("UPDATE bail SET statut = 'clos' WHERE id = ?").run(ctx.bail.id);
    const reponse = await request(ctx.app).post(`/api/appels/${appel.id}/envoyer`).set('Cookie', cookie).expect(409);
    expect(reponse.body.erreur).toMatch(/clos/);
  });

  it('bloque l’envoi sans mail de locataire', async () => {
    ctx = creerContexte();
    const { cookie } = await session(request, ctx);
    const appel = await preparerAppel();
    ctx.db.prepare("UPDATE bail SET locataire_email = '' WHERE id = ?").run(ctx.bail.id);
    await request(ctx.app).post(`/api/appels/${appel.id}/envoyer`).set('Cookie', cookie).expect(409);
  });

  it('bloque un second envoi d’un appel confirmé', async () => {
    ctx = creerContexte();
    const { cookie } = await session(request, ctx);
    const appel = await preparerAppel();
    await request(ctx.app).post(`/api/appels/${appel.id}/envoyer`).set('Cookie', cookie).expect(200);
    await request(ctx.app).post(`/api/appels/${appel.id}/confirmer-manuel`).set('Cookie', cookie).send({}).expect(200);
    await request(ctx.app).post(`/api/appels/${appel.id}/envoyer`).set('Cookie', cookie).expect(409);
  });

  it('annule un appel avec motif obligatoire', async () => {
    ctx = creerContexte();
    const { cookie } = await session(request, ctx);
    const appel = await preparerAppel();
    await request(ctx.app).post(`/api/appels/${appel.id}/annuler`).set('Cookie', cookie).send({}).expect(400);
    const reponse = await request(ctx.app).post(`/api/appels/${appel.id}/annuler`).set('Cookie', cookie).send({ motif: 'doublon' }).expect(200);
    expect(reponse.body.appel.statut).toBe('annule');
  });

  it('génère la quittance seulement après confirmation', async () => {
    ctx = creerContexte();
    const { cookie } = await session(request, ctx);
    const appel = await preparerAppel();
    await request(ctx.app).post(`/api/appels/${appel.id}/envoyer`).set('Cookie', cookie).expect(200);
    await request(ctx.app).get(`/api/appels/${appel.id}/quittance.pdf`).set('Cookie', cookie).expect(409);
    await request(ctx.app).post(`/api/appels/${appel.id}/confirmer-manuel`).set('Cookie', cookie).send({}).expect(200);
    const pdf = await request(ctx.app).get(`/api/appels/${appel.id}/quittance.pdf`).set('Cookie', cookie).expect(200);
    expect(pdf.headers['content-type']).toMatch(/application\/pdf/);
    const ligne = ctx.db.prepare('SELECT * FROM quittance WHERE appel_id = ?').get(appel.id);
    expect(fs.existsSync(ligne.chemin_pdf)).toBe(true);
  });
});
