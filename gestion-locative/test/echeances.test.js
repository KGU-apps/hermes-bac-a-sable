import { describe, it, expect, afterEach } from 'vitest';
import { creerContexte } from './helpers.js';
import { ajouterJours } from '../src/dates.js';
import { genererEcheances, listerEcheances, notifierEcheancesDues } from '../src/echeances.js';

let ctx;
afterEach(() => ctx?.fermer());

describe('échéances du bail', () => {
  it('dérive les échéances du bail, révision exclue sans clause', () => {
    ctx = creerContexte();
    genererEcheances(ctx.db, ctx.bail);
    const types = listerEcheances(ctx.db, ctx.bail.id).map((e) => e.type);
    expect(types).toContain('conge_bailleur');
    expect(types).toContain('fin_bail');
    expect(types).toContain('regularisation_charges');
    expect(types).toContain('assurance');
    expect(types).not.toContain('revision_irl');
  });

  it('place le congé bailleur trois mois avant le terme avec un rappel J-120', () => {
    ctx = creerContexte();
    genererEcheances(ctx.db, ctx.bail);
    const conge = ctx.db.prepare("SELECT * FROM echeance WHERE type = 'conge_bailleur'").get();
    expect(conge.date_cible).toBe('2027-04-01');
    expect(conge.date_rappel).toBe(ajouterJours('2027-04-01', -120));
  });

  it('crée une échéance de révision quand la clause existe', () => {
    ctx = creerContexte();
    ctx.db.prepare("UPDATE bail SET clause_revision = 1, irl_valeur_reference = 146.5 WHERE id = ?").run(ctx.bail.id);
    const bail = ctx.db.prepare('SELECT * FROM bail WHERE id = ?').get(ctx.bail.id);
    genererEcheances(ctx.db, bail);
    expect(ctx.db.prepare("SELECT COUNT(*) n FROM echeance WHERE type = 'revision_irl'").get().n).toBe(1);
  });

  it('ne duplique pas les échéances au recalcul', () => {
    ctx = creerContexte();
    genererEcheances(ctx.db, ctx.bail);
    const avant = listerEcheances(ctx.db, ctx.bail.id).length;
    genererEcheances(ctx.db, ctx.bail);
    expect(listerEcheances(ctx.db, ctx.bail.id).length).toBe(avant);
  });

  it('notifie chaque rappel une seule fois', async () => {
    ctx = creerContexte({ maintenant: '2026-12-05T08:00:00Z' });
    genererEcheances(ctx.db, ctx.bail);
    const premier = await notifierEcheancesDues(ctx.db, ctx.config);
    const second = await notifierEcheancesDues(ctx.db, ctx.config);
    expect(premier).toBeGreaterThan(0);
    expect(second).toBe(0);
    expect(ctx.db.prepare("SELECT COUNT(*) n FROM journal WHERE action = 'echeance_notifiee'").get().n).toBe(premier);
  });

  it('signale l’absence de clause sur l’échéance anniversaire', async () => {
    ctx = creerContexte({ maintenant: '2027-05-05T08:00:00Z' });
    genererEcheances(ctx.db, ctx.bail);
    await notifierEcheancesDues(ctx.db, ctx.config);
    const ligne = ctx.db.prepare("SELECT detail FROM journal WHERE action = 'echeance_notifiee' AND detail LIKE '%anniversaire%'").get();
    expect(ligne.detail).toMatch(/aucune hausse/);
  });
});
