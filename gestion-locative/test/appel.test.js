import { describe, it, expect, afterEach } from 'vitest';
import { creerContexte } from './helpers.js';
import { calculerMontantAppel, creerAppel, genererAppelsDus, transitionnerStatut, confirmerAppel } from '../src/appel.js';

let ctx;
afterEach(() => ctx?.fermer());

describe('appels de loyer', () => {
  it('fige le montant au loyer HC + provisions, en centimes entiers', () => {
    ctx = creerContexte();
    expect(calculerMontantAppel(ctx.bail)).toEqual({ hc: 134000, charges: 8000, total: 142000 });
    const { appel } = creerAppel(ctx.db, ctx.bail, '2026-12');
    expect(appel.montant_total).toBe(142000);
    expect(appel.date_echeance).toBe('2026-12-03');
    expect(appel.statut).toBe('prepare');
  });

  it('ne crée pas deux appels pour la même période', () => {
    ctx = creerContexte();
    const premier = creerAppel(ctx.db, ctx.bail, '2026-12');
    const second = creerAppel(ctx.db, ctx.bail, '2026-12');
    expect(premier.cree).toBe(true);
    expect(second.cree).toBe(false);
    expect(ctx.db.prepare('SELECT COUNT(*) n FROM appel').get().n).toBe(1);
  });

  it('génère 12 appels sur la durée du bail, une fois tous échus', () => {
    ctx = creerContexte({ maintenant: '2027-06-28T08:00:00Z' });
    genererAppelsDus(ctx.db);
    const total = ctx.db.prepare('SELECT COUNT(*) n FROM appel').get().n;
    expect(total).toBe(12);
    expect(ctx.db.prepare("SELECT periode FROM appel ORDER BY periode").all()[0].periode).toBe('2026-07');
    expect(ctx.db.prepare('SELECT periode FROM appel ORDER BY periode DESC').get().periode).toBe('2027-06');
  });

  it('n’anticipe jamais de plus de trois jours', () => {
    ctx = creerContexte({ maintenant: '2026-12-01T08:00:00Z' });
    genererAppelsDus(ctx.db);
    const periodes = ctx.db.prepare('SELECT periode FROM appel').all().map((l) => l.periode);
    expect(periodes).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
  });

  it('refuse une transition illégale', () => {
    ctx = creerContexte();
    const { appel } = creerAppel(ctx.db, ctx.bail, '2026-12');
    expect(() => transitionnerStatut(ctx.db, appel, 'confirme')).toThrow(/Transition interdite/);
  });

  it('confirme de façon idempotente', () => {
    ctx = creerContexte();
    const { appel } = creerAppel(ctx.db, ctx.bail, '2026-12');
    const envoye = transitionnerStatut(ctx.db, appel, 'envoye', { envoye_le: '2026-12-01T08:00:00Z' });
    const premier = confirmerAppel(ctx.db, envoye, { canal: 'lien' });
    const second = confirmerAppel(ctx.db, premier.appel, { canal: 'lien' });
    expect(premier.idempotent).toBe(false);
    expect(second.idempotent).toBe(true);
    expect(ctx.db.prepare("SELECT COUNT(*) n FROM journal WHERE action = 'appel_confirme'").get().n).toBe(1);
  });
});
