# Plan de code — application de gestion locative

Cible : `gestion-locative/`, Node.js 26 (le README parle de 22, la machine a 26 : écrire du code compatible 22+). Mono-processus : UI statique, API JSON, planificateur interne par `setInterval` sur une horloge injectable. Aucune dépendance à un service externe hors SMTP.

## Dépendances (imposées, ne rien ajouter d'autre)

`express`, `better-sqlite3-multiple-ciphers`, `nodemailer`, `pdfkit`, `nanoid`, `dotenv`, et en dev `vitest`, `supertest`.

- `better-sqlite3-multiple-ciphers` : SQLite chiffré (PRAGMA key), c'est la base « sécurisée » demandée.
- `nodemailer` : SMTP transactionnel, transport bouchonné en test (JSON transport).
- `pdfkit` : quittances.

## Arborescence attendue

```
gestion-locative/
  package.json            scripts: start, test, seed
  .env.example            GL_DB_KEY, GL_SMTP_*, GL_FROM, GL_BASE_URL, GL_TELEGRAM_TOKEN/CHAT_ID
  src/
    app.js                création de l'app Express (aucun listen)
    server.js             listen + démarrage du planificateur
    db.js                 ouverture SQLCipher, PRAGMA key, migrations
    migrations/001.sql    schéma complet
    horloge.js            now() injectable
    regles/irl.js         calcul plafond, zone tendue, motif de congé, préavis
    appel.js              création d'un appel, calcul du montant, états
    envoi.js              construction du mail + envoi + journal
    echeances.js          génération et rappels d'échéances
    relances.js           relance J+3, J+7, litige J+10
    routes/               bail, appels, confirmation, quittance, echeances, auth, admin
  public/                 UI statique (voir plus bas)
  test/                   vitest + supertest
```

## Modèle (centimes, dates civiles `AAAA-MM-JJ`, horodatages ISO 8601 UTC)

`bail` (id, debut, fin, duree_mois, loyer_hc, provisions, jour_echeance, depot, clause_revision 0/1, trimestre_irl, code_postal, zone_tendue, statut) — `appel` (id, bail_id, periode `AAAA-MM`, montant_hc, montant_charges, montant_total, statut, prepare_le, envoye_le, confirme_le, relance1_le, relance2_le, jeton, jeton_expire_le, mode) — `quittance` (id, appel_id, date_generation, chemin_pdf, envoyee_le) — `echeance` (id, bail_id, type, date_cible, date_rappel, statut, payload JSON, notes) — `journal` (id, at, acteur, action, entite, entite_id, detail) — `parametres` (cle, valeur JSON) — `relance_regle` non nécessaire, valeurs en dur dans `relances.js`.

Statuts d'appel : `prepare`, `envoye`, `confirme`, `relance1`, `relance2`, `litige`, `annule`. Transitions contrôlées par une table dans `appel.js`, toute transition illégale lève une erreur explicite.

Types d'échéance avec leur date cible dérivée du bail : `anniversaire` (fin - 1 an → 2027-07-01, rappel J-60), `conge_bailleur` (fin - 3 mois → 2027-04-01, rappel J-45), `regularisation_charges` (fin - 1 mois, rappel J-15), `assurance` (rappel annuel), `fin_bail` (fin, rappel J-90). `revision_irl` générée seulement si `clause_revision = 1`.

## Routes

Bailleur : `POST /api/bail`, `GET /api/bail`, `PATCH /api/bail`, `GET /api/appels`, `POST /api/appels/:id/envoyer`, `POST /api/appels/:id/confirmer-manuel`, `GET /api/appels/:id/quittance.pdf`, `GET /api/echeances`, `PATCH /api/echeances/:id`, `GET /api/journal`.
Locataire, sans session : `GET /c/:jeton` (page récapitulative + bouton), `POST /c/:jeton` (confirmation, idempotent).
Auth bailleur : `POST /api/auth/demande` (magic link), `GET /api/auth/lien?t=`, cookie `HttpOnly`/`SameSite=Lax`/`Secure` 30 j, TOTP optionnel si `GL_TOTP_SECRET`.

Défenses : jeton de confirmation `nanoid(32)` valable 60 jours, un seul usage ; une requête API sans session → 401 ; rate limit simple en mémoire sur `/api/auth/demande` et `/c/:jeton` ; en-têtes CSP, HSTS, `X-Frame-Options: DENY`.

## Règles métier à tester

- Montant = loyer HC + provisions du bail, en centimes, jamais recalculé depuis une saisie libre.
- 12 appels par an, un par période, pas de doublon même en double clic (contrainte `UNIQUE(bail_id, periode)`).
- Mois courts, changement d'heure et fuseau : tout en UTC.
- Émission programmée J-3 avant l'échéance ; anticipation si le planificateur redémarre (rattrapage des tâches échues au démarrage).
- Confirmation idempotente : second POST sur le même jeton → 200 sans doublon, statut inchangé.
- Relances : J+3 puis J+7 sans confirmation, J+10 → `litige` + alerte.
- Échéances : recalculées à chaque modification du bail, pas de doublon par `(bail_id, type, date_cible)`.
- Blocage de l'envoi si le bail est `clos` ou l'appel `confirme`.

## UI minimale (servie depuis `public/`)

Trois vues, HTML/CSS/JS sans framework ni CDN : tableau de bord (appels du mois, bouton Envoyer, état des échéances, avertissement « pas de clause de révision »), fiche bail (lecture + édition), page de confirmation locataire (montant, période, bouton). Sobriété, lisible sur mobile, montants en euros formatés à la française.

## Recette

`npm test` doit passer intégralement, base de test en mémoire ou fichier temporaire chiffré. Fournir un `npm run seed` qui crée le bail de `BAIL.md` et les appels de 2026-07 à 2026-12 (les mois passés marqués `confirme` avec note « import », décembre `prepare`). Aucune secret en dur, tout par `.env`. Le serveur doit démarrer sans SMTP configuré (transport JSON de secours, mail écrit dans le journal).
