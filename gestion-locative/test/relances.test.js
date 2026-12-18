import { describe, it, expect, afterEach } from 'vitest';
import { creerContexte } from './helpers.js';
import { creerAppel, transitionnerStatut, confirmerAppel } from '../src/appel.js';
import { controleQuotidien } from '../src/relances.js';
import { figerHorloge } from '../src/horloge.js';

let ctx;
afterEach(() => ctx?.fermer());

async function appelEnvoye(contexte) {
  const { appel } = creerAppel(contexte.db, contexte.bail, '2026-12');
  return transitionnerStatut(contexte.db, appel, 'envoye', { envoye_le: '2026-12-03T08:00:00Z' });
}

describe('relances automatiques', () => {
  it('ne relance pas avant J+3', async () => {
    ctx = creerContexte({ maintenant: '2026-12-04T08:00:00Z' });
    await appelEnvoye(ctx);
    const resultats = await controleQuotidien(ctx.db, ctx.config, ctx.transport);
    expect(resultats).toEqual([]);
  });

  it('envoie la relance 1 à J+3', async () => {
    ctx = creerContexte({ maintenant: '2026-12-06T08:00:00Z' });
    const appel = await appelEnvoye(ctx);
    await controleQuotidien(ctx.db, ctx.config, ctx.transport);
    expect(ctx.db.prepare('SELECT statut FROM appel WHERE id = ?').get(appel.id).statut).toBe('relance1');
    expect(ctx.db.prepare('SELECT COUNT(*) n FROM relance WHERE appel_id = ?').get(appel.id).n).toBe(1);
  });

  it('envoie la relance 2 à J+7 sans confirmation', async () => {
    ctx = creerContexte({ maintenant: '2026-12-06T08:00:00Z' });
    const appel = await appelEnvoye(ctx);
    await controleQuotidien(ctx.db, ctx.config, ctx.transport);
    figerHorloge('2026-12-10T08:00:00Z');
    await controleQuotidien(ctx.db, ctx.config, ctx.transport);
    expect(ctx.db.prepare('SELECT statut FROM appel WHERE id = ?').get(appel.id).statut).toBe('relance2');
  });

  it('bascule en litige et alerte à J+10', async () => {
    ctx = creerContexte({ maintenant: '2026-12-13T08:00:00Z' });
    const appel = await appelEnvoye(ctx);
    await controleQuotidien(ctx.db, ctx.config, ctx.transport);
    const relu = ctx.db.prepare('SELECT * FROM appel WHERE id = ?').get(appel.id);
    expect(relu.statut).toBe('litige');
    expect(relu.litige_le).toBeTruthy();
    const alerte = ctx.db.prepare("SELECT * FROM journal WHERE action = 'alerte_litige'").get();
    expect(alerte).toBeTruthy();
    expect(JSON.parse(alerte.detail).message).toMatch(/420,00/);
  });

  it('relance aussi un appel déjà en relance 1 jusqu’au litige', async () => {
    ctx = creerContexte({ maintenant: '2026-12-11T08:00:00Z' });
    const appel = await appelEnvoye(ctx);
    ctx.db.prepare("UPDATE appel SET statut = 'relance1' WHERE id = ?").run(appel.id);
    await controleQuotidien(ctx.db, ctx.config, ctx.transport);
    expect(ctx.db.prepare('SELECT statut FROM appel WHERE id = ?').get(appel.id).statut).toBe('relance2');
  });

  it('arrête les relances sur un appel confirmé', async () => {
    ctx = creerContexte({ maintenant: '2026-12-13T08:00:00Z' });
    const appel = await appelEnvoye(ctx);
    confirmerAppel(ctx.db, appel, { canal: 'lien' });
    const resultats = await controleQuotidien(ctx.db, ctx.config, ctx.transport);
    expect(resultats).toEqual([]);
    expect(ctx.db.prepare('SELECT statut FROM appel WHERE id = ?').get(appel.id).statut).toBe('confirme');
  });
});
