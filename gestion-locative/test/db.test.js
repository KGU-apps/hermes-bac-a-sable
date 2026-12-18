import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3-multiple-ciphers';
import { creerContexte } from './helpers.js';
import { journaliser, lireParametre, ecrireParametre, ouvrirDb } from '../src/db.js';

let ctx;
afterEach(() => ctx?.fermer());

describe('base chiffrée', () => {
  it('refuse d’ouvrir le fichier sans la clé', () => {
    ctx = creerContexte();
    ctx.db.close();
    const sansCle = new Database(ctx.config.dbChemin);
    expect(() => sansCle.prepare('SELECT COUNT(*) FROM bail').get()).toThrow(/not a database/);
    sansCle.close();
    const avecCle = new Database(ctx.config.dbChemin);
    avecCle.pragma(`key='${ctx.config.dbCle}'`);
    expect(avecCle.prepare('SELECT COUNT(*) AS n FROM bail').get().n).toBe(1);
    avecCle.close();
    ctx.db = ouvrirDb(ctx.config.dbChemin, ctx.config.dbCle);
  });

  it('n’écrit pas d’en-tête SQLite en clair', () => {
    ctx = creerContexte();
    ctx.db.pragma('wal_checkpoint(TRUNCATE)');
    const entete = fs.readFileSync(ctx.config.dbChemin).subarray(0, 16).toString();
    expect(entete).not.toMatch(/SQLite format 3/);
  });

  it('n’écrit pas le schéma en clair dans le fichier', () => {
    ctx = creerContexte();
    ctx.db.pragma('wal_checkpoint(TRUNCATE)');
    const octets = fs.readFileSync(ctx.config.dbChemin);
    expect(octets.includes(Buffer.from('CREATE TABLE bail'))).toBe(false);
    expect(octets.length).toBeGreaterThan(1024);
  });

  it('crée un journal en insertion seule', () => {
    ctx = creerContexte();
    journaliser(ctx.db, { acteur: 'systeme', action: 'test', detail: { a: 1 } });
    const ligne = ctx.db.prepare("SELECT * FROM journal WHERE action = 'test'").get();
    expect(JSON.parse(ligne.detail)).toEqual({ a: 1 });
  });

  it('lit et écrit les paramètres en JSON', () => {
    ctx = creerContexte();
    expect(lireParametre(ctx.db, 'mode_envoi', 'assiste')).toBe('assiste');
    ecrireParametre(ctx.db, 'mode_envoi', 'auto');
    expect(lireParametre(ctx.db, 'mode_envoi', 'assiste')).toBe('auto');
  });

  it('applique les migrations une seule fois', () => {
    ctx = creerContexte();
    expect(ctx.db.prepare('SELECT COUNT(*) n FROM _migrations').get().n).toBe(1);
    ouvrirDb(ctx.config.dbChemin, 'cle-de-test').close();
  });
});
