import { describe, it, expect, afterEach } from 'vitest';
import request from 'supertest';
import { creerContexte, session } from './helpers.js';
import { codeTotp, reinitialiserLimites } from '../src/auth.js';

let ctx;
afterEach(() => { ctx?.fermer(); reinitialiserLimites(); });

describe('authentification du bailleur', () => {
  it('refuse l’API sans session', async () => {
    ctx = creerContexte();
    await request(ctx.app).get('/api/bail').expect(401);
    await request(ctx.app).get('/api/appels').expect(401);
  });

  it('ouvre une session par lien magique à usage unique', async () => {
    ctx = creerContexte();
    await request(ctx.app).post('/api/auth/demande').send({ email: 'bailleur@example.test' }).expect(200);
    const lien = ctx.db.prepare('SELECT * FROM liens_magiques ORDER BY rowid DESC LIMIT 1').get();
    const ouverture = await request(ctx.app).get('/api/auth/lien').query({ t: lien.jeton }).expect(302);
    const cookie = ouverture.headers['set-cookie'][0];
    expect(cookie).toMatch(/HttpOnly/);
    await request(ctx.app).get('/api/bail').set('Cookie', cookie).expect(200);
    await request(ctx.app).get('/api/auth/lien').query({ t: lien.jeton }).expect(401);
  });

  it('refuse une adresse qui n’est pas celle du bailleur', async () => {
    ctx = creerContexte();
    ctx.config.emailBailleur = 'moi@example.test';
    await request(ctx.app).post('/api/auth/demande').send({ email: 'autre@example.test' }).expect(403);
  });

  it('exige le code TOTP quand un secret est configuré', async () => {
    ctx = creerContexte();
    ctx.config.totpSecret = 'JBSWY3DPEHPK3PXP';
    await request(ctx.app).post('/api/auth/demande').send({ email: 'bailleur@example.test' }).expect(200);
    const lien = ctx.db.prepare('SELECT * FROM liens_magiques ORDER BY rowid DESC LIMIT 1').get();
    const page = await request(ctx.app).get('/api/auth/lien').query({ t: lien.jeton }).expect(200);
    expect(page.text).toMatch(/Code d'authentification/);
    const reponse = await request(ctx.app)
      .get('/api/auth/lien')
      .query({ t: lien.jeton, code: codeTotp(ctx.config.totpSecret).courant });
    expect(reponse.status).toBe(302);
    expect(reponse.headers['set-cookie'][0]).toMatch(/gl_session/);
  });

  it('limite les demandes répétées', async () => {
    ctx = creerContexte();
    for (let i = 0; i < 5; i += 1) {
      await request(ctx.app).post('/api/auth/demande').send({ email: 'bailleur@example.test' }).expect(200);
    }
    await request(ctx.app).post('/api/auth/demande').send({ email: 'bailleur@example.test' }).expect(429);
  });

  it('fournit une session réutilisable par le helper', async () => {
    ctx = creerContexte();
    const { cookie } = await session(request, ctx);
    await request(ctx.app).get('/api/bail').set('Cookie', cookie).expect(200);
  });
});

