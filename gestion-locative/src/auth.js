// Authentification du bailleur : lien magique à usage unique, session cookie,
// TOTP optionnel. Un seul compte (SPECS §8).
import crypto from 'node:crypto';
import { nanoid } from 'nanoid';
import { journaliser } from './db.js';
import { maintenant, maintenantIso } from './horloge.js';
import { ErreurHttp } from './erreurs.js';

export const COOKIE = 'gl_session';
const DUREE_LIEN_MIN = 15;
const DUREE_SESSION_JOURS = 30;

// Limitation de débit en mémoire : N tentatives par fenêtre et par clé.
const seaux = new Map();
export function limiter(cle, max = 5, fenetreMs = 15 * 60 * 1000) {
  const maintenantMs = Date.now();
  const seau = seaux.get(cle) || { compte: 0, debut: maintenantMs };
  if (maintenantMs - seau.debut > fenetreMs) {
    seau.compte = 0;
    seau.debut = maintenantMs;
  }
  seau.compte += 1;
  seaux.set(cle, seau);
  if (seau.compte > max) throw new ErreurHttp('Trop de tentatives, réessayez plus tard.', 429);
}

export function reinitialiserLimites() {
  seaux.clear();
}

function base32(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret.toUpperCase().replace(/[^A-Z2-7]/g, '')) {
    bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  }
  const octets = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) octets.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(octets);
}

// Code TOTP RFC 6238 (SHA-1, 6 chiffres, pas de 30 s), fenêtre ±1.
export function codeTotp(secret, instant = maintenant()) {
  const pas = Math.floor(instant.getTime() / 30000);
  const cle = base32(secret);
  const hmac = (n) => {
    const tampon = Buffer.alloc(8);
    tampon.writeUInt32BE(Math.floor(n / 2 ** 32), 0);
    tampon.writeUInt32BE(n % 2 ** 32, 4);
    return crypto.createHmac('sha1', cle).update(tampon).digest();
  };
  const calculer = (n) => {
    const h = hmac(n);
    const decalage = h[h.length - 1] & 0x0f;
    const valeur = h.readUInt32BE(decalage) & 0x7fffffff;
    return String(valeur % 1000000).padStart(6, '0');
  };
  return { verifier: (fourni) => [pas - 1, pas, pas + 1].some((n) => calculer(n) === String(fourni || '').trim()), courant: calculer(pas) };
}

export function totpActif(config) {
  return Boolean(config.totpSecret);
}

export async function demanderLien(db, config, transport, email) {
  if (config.emailBailleur && email !== config.emailBailleur) {
    throw new ErreurHttp("Cette adresse n'est pas celle du bailleur.", 403);
  }
  const jeton = nanoid(32);
  const expire = new Date(maintenant().getTime() + DUREE_LIEN_MIN * 60000).toISOString();
  db.prepare('INSERT INTO liens_magiques (jeton, email, expire_le) VALUES (?, ?, ?)').run(jeton, email, expire);
  const lien = `${config.baseUrl}/api/auth/lien?t=${jeton}`;
  await transport.transport.sendMail({
    from: config.expediteur,
    to: email,
    subject: 'Connexion à la gestion locative',
    text: `Lien de connexion valable ${DUREE_LIEN_MIN} minutes, à usage unique :\n${lien}`,
  });
  journaliser(db, { acteur: 'systeme', action: 'lien_magique_demande', detail: { email } });
  return { envoye: true, expire_le: expire };
}

export function consommerLien(db, config, jeton, code) {
  const lien = db.prepare('SELECT * FROM liens_magiques WHERE jeton = ?').get(jeton);
  if (!lien) throw new ErreurHttp('Lien inconnu.', 401);
  if (lien.utilise_le) throw new ErreurHttp('Lien déjà utilisé.', 401);
  if (lien.expire_le < maintenantIso()) throw new ErreurHttp('Lien expiré.', 401);
  if (totpActif(config) && !codeTotp(config.totpSecret).verifier(code)) {
    throw new ErreurHttp('Code TOTP invalide.', 401);
  }
  db.prepare('UPDATE liens_magiques SET utilise_le = ? WHERE jeton = ?').run(maintenantIso(), jeton);
  return ouvrirSession(db, lien.email);
}

export function ouvrirSession(db, email) {
  const jeton = nanoid(40);
  const expire = new Date(maintenant().getTime() + DUREE_SESSION_JOURS * 86400000).toISOString();
  db.prepare('INSERT INTO sessions (jeton, email, created_at, expire_le) VALUES (?, ?, ?, ?)')
    .run(jeton, email, maintenantIso(), expire);
  journaliser(db, { acteur: 'bailleur', action: 'session_ouverte', detail: { email } });
  return { jeton, expire_le: expire };
}

export function sessionValide(db, jeton) {
  if (!jeton) return null;
  const session = db.prepare('SELECT * FROM sessions WHERE jeton = ?').get(jeton);
  if (!session || session.expire_le < maintenantIso()) return null;
  return session;
}

export function fermerSession(db, jeton) {
  db.prepare('DELETE FROM sessions WHERE jeton = ?').run(jeton);
}

export function optionsCookie(config) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.baseUrl.startsWith('https://'),
    path: '/',
    maxAge: DUREE_SESSION_JOURS * 86400000,
  };
}
