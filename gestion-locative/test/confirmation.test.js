import { describe, it, expect, afterEach } from 'vitest';
import request from 'supertest';
import { creerContexte } from './helpers.js';
import { creerAppel, transitionnerStatut } from '../src/appel.js';
import { ajouterJours } from '../src/dates.js';
import { aujourdhuiCivil } from '../src/horloge.js';

let ctx;
afterEach(() => ctx?.fermer());

async function appelEnvoye() {
  const { appel } = creerAppel(ctx.db, ctx.bail, '2026-12');
  return transitionnerStatut(ctx.db, appel, 'envoye', { envoye_le: '2026-12-01T08:00:00Z' });
}

describe('confirmation par le locataire', () => {
  it('affiche la page sans session', async () => {
    ctx = creerContexte();
    const appel = await appelEnvoye();
    const page = await request(ctx.app).get(`/c/${appel.jeton}`).expect(200);
    expect(page.text).toMatch(/1\s?420,00/);
    expect(page.text).toMatch(/2026-12/);
  });

  it('confirme l’appel au premier clic', async () => {
    ctx = creerContexte();
    const appel = await appelEnvoye();
    const reponse = await request(ctx.app).post(`/c/${appel.jeton}`).expect(200);
    expect(reponse.body.statut).toBe('confirme');
    const relu = ctx.db.prepare('SELECT * FROM appel WHERE id = ?').get(appel.id);
    expect(relu.statut).toBe('confirme');
    expect(relu.confirme_le).toBeTruthy();
    expect(relu.canal_confirmation).toBe('lien');
  });

  it('ne crée pas de doublon au second clic', async () => {
    ctx = creerContexte();
    const appel = await appelEnvoye();
    await request(ctx.app).post(`/c/${appel.jeton}`).expect(200);
    const second = await request(ctx.app).post(`/c/${appel.jeton}`).expect(200);
    expect(second.body.idempotent).toBe(true);
    expect(ctx.db.prepare("SELECT COUNT(*) n FROM journal WHERE action = 'appel_confirme'").get().n).toBe(1);
  });

  it('journalise la confirmation avec l’acteur locataire', async () => {
    ctx = creerContexte();
    const appel = await appelEnvoye();
    await request(ctx.app).post(`/c/${appel.jeton}`);
    const entree = ctx.db.prepare("SELECT * FROM journal WHERE action = 'appel_confirme'").get();
    expect(entree.acteur).toBe('locataire');
  });

  it('refuse un jeton inconnu', async () => {
    ctx = creerContexte();
    await request(ctx.app).get('/c/inconnu').expect(404);
  });

  it('refuse un jeton expiré', async () => {
    ctx = creerContexte();
    const appel = await appelEnvoye();
    ctx.db.prepare('UPDATE appel SET jeton_expire_le = ? WHERE id = ?').run(ajouterJours(aujourdhuiCivil(), -1), appel.id);
    const reponse = await request(ctx.app).get(`/c/${appel.jeton}`).expect(410);
    expect(reponse.body.erreur).toMatch(/expiré/);
  });
});
