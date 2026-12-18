import { describe, it, expect, afterEach } from 'vitest';
import request from 'supertest';
import { creerContexte, BAIL_TEST, session } from './helpers.js';

let ctx;
afterEach(() => ctx?.fermer());

describe('saisie du bail', () => {
  it('crée le bail, calcule la zone tendue et les échéances', async () => {
    ctx = creerContexte({ avecBail: false });
    const { cookie } = await session(request, ctx);
    const reponse = await request(ctx.app).post('/api/bail').set('Cookie', cookie).send(BAIL_TEST).expect(201);
    expect(reponse.body.bail.zone_tendue).toBe(1);
    expect(reponse.body.total_mensuel).toBe(142000);
    expect(ctx.db.prepare('SELECT COUNT(*) n FROM echeance').get().n).toBeGreaterThan(0);
    await request(ctx.app).post('/api/bail').set('Cookie', cookie).send(BAIL_TEST).expect(409);
  });

  it('refuse une fin antérieure au début', async () => {
    ctx = creerContexte({ avecBail: false });
    const { cookie } = await session(request, ctx);
    const reponse = await request(ctx.app)
      .post('/api/bail')
      .set('Cookie', cookie)
      .send({ ...BAIL_TEST, debut: '2027-07-01', fin: '2026-07-01' })
      .expect(400);
    expect(reponse.body.erreur).toMatch(/postérieure/);
  });

  it('refuse un montant en euros décimal', async () => {
    ctx = creerContexte({ avecBail: false });
    const { cookie } = await session(request, ctx);
    await request(ctx.app).post('/api/bail').set('Cookie', cookie).send({ ...BAIL_TEST, loyer_hc: 1340.5 }).expect(400);
  });

  it('refuse une clause de révision sans IRL de référence', async () => {
    ctx = creerContexte({ avecBail: false });
    const { cookie } = await session(request, ctx);
    await request(ctx.app)
      .post('/api/bail')
      .set('Cookie', cookie)
      .send({ ...BAIL_TEST, clause_revision: true })
      .expect(400);
  });

  it('applique une modification au bail et recalcule les échéances', async () => {
    ctx = creerContexte();
    const { cookie } = await session(request, ctx);
    const reponse = await request(ctx.app).patch('/api/bail').set('Cookie', cookie).send({ provisions: 9000 }).expect(200);
    expect(reponse.body.total_mensuel).toBe(143000);
    const journal = ctx.db.prepare("SELECT * FROM journal WHERE action = 'bail_modifie'").get();
    expect(journal).toBeTruthy();
  });
});
