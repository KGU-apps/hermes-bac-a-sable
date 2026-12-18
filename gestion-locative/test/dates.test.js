import { describe, it, expect } from 'vitest';
import { ajouterJours, ajouterMois, differenceJours, jourEcheance, periodeSuivante } from '../src/dates.js';

describe('dates civiles', () => {
  it('ramène le jour d’échéance au dernier jour du mois court', () => {
    expect(jourEcheance('2026-02', 3)).toBe('2026-02-03');
    expect(jourEcheance('2026-02', 31)).toBe('2026-02-28');
    expect(jourEcheance('2028-02', 31)).toBe('2028-02-29');
    expect(jourEcheance('2026-04', 31)).toBe('2026-04-30');
  });

  it('ajoute des mois en ramenant au dernier jour', () => {
    expect(ajouterMois('2026-01-31', 1)).toBe('2026-02-28');
    expect(ajouterMois('2026-07-01', -3)).toBe('2026-04-01');
    expect(ajouterMois('2026-12-15', 1)).toBe('2027-01-15');
  });

  it('reste stable au changement d’heure (tout en UTC)', () => {
    expect(ajouterJours('2026-10-24', 1)).toBe('2026-10-25');
    expect(ajouterJours('2026-03-28', 1)).toBe('2026-03-29');
    expect(differenceJours('2026-03-28', '2026-03-29')).toBe(1);
  });

  it('passe d’une période à la suivante, y compris au changement d’année', () => {
    expect(periodeSuivante('2026-12')).toBe('2027-01');
    expect(periodeSuivante('2026-07')).toBe('2026-08');
  });

  it('compte en jours signés', () => {
    expect(differenceJours('2026-12-01', '2026-12-11')).toBe(10);
    expect(differenceJours('2026-12-11', '2026-12-01')).toBe(-10);
  });
});
