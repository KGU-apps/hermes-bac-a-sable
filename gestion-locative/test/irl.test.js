import { describe, it, expect } from 'vitest';
import { estZoneEncadree, plafondRevision, peutReviser, PREAVIS_LOCATAIRE_MOIS } from '../src/regles/irl.js';

describe('révision IRL', () => {
  it('plafonne au centime avec un ratio à quatre décimales', () => {
    // 149,2 / 146,5 = 1,01843... -> 1,0184 -> 136 465,6 -> 136 466 centimes
    expect(plafondRevision({ loyerHc: 134000, irlReference: 146.5, irlNouvelle: 149.2 })).toBe(136466);
  });

  it('renvoie null si un ingrédient manque', () => {
    expect(plafondRevision({ loyerHc: 134000, irlReference: null, irlNouvelle: 149.2 })).toBeNull();
  });

  it('refuse la révision sans clause de révision', () => {
    const verdict = peutReviser({ bail: { clause_revision: 0, irl_valeur_reference: 146.5 } });
    expect(verdict.ok).toBe(false);
    expect(verdict.raison).toMatch(/Pas de clause/);
  });

  it('refuse une deuxième révision dans les 12 mois', () => {
    const verdict = peutReviser({
      bail: { clause_revision: 1, irl_valeur_reference: 146.5 },
      derniereRevision: '2027-01-01',
      aujourdhui: '2027-06-01',
    });
    expect(verdict.ok).toBe(false);
    expect(verdict.raison).toMatch(/moins de 12 mois/);
  });

  it('accepte après 12 mois avec clause et indice', () => {
    const verdict = peutReviser({
      bail: { clause_revision: 1, irl_valeur_reference: 146.5 },
      derniereRevision: '2027-01-01',
      aujourdhui: '2028-02-01',
    });
    expect(verdict.ok).toBe(true);
  });

  it('repère les zones encadrées par code postal et retient 1 mois de préavis', () => {
    expect(estZoneEncadree('75017')).toBe(true);
    expect(estZoneEncadree('44000')).toBe(false);
    expect(PREAVIS_LOCATAIRE_MOIS).toBe(1);
  });
});
