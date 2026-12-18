# Gestion locative LMNP

Outil local mono-bailleur pour un logement meublé : préparation et envoi des appels de fonds mensuels, confirmation tracée par le locataire, information du bailleur, rappels d'échéances du bail, journal d'audit et quittances PDF.

- `docs/BRIEF.md` — objectif, cas d'usage, contraintes, risques
- `docs/SPECS.md` — modèle de données, règles de droit sourcées, sécurité, plan de livraison
- `docs/TECH.md` — décisions techniques, plan par lots
- `docs/BAIL.md` — données du bail de recette
- `docs/QUESTIONS.md` — décisions ouvertes (Q9 non tranchée : domaine expéditeur et compte transactionnel)

## Démarrage

```sh
npm install
cp .env.example .env      # renseigner GL_DB_KEY au minimum
npm run seed              # jeu de recette : bail de BAIL.md, appels 07→12/2026
npm start                 # http://localhost:8099
```

Connexion : renseigner `GL_BAILLEUR_EMAIL`, puis demander un lien depuis le tableau de bord (ou `POST /api/auth/demande`). Sans SMTP configuré, le lien est écrit au journal : `node tools/lien.mjs` l'affiche pour la recette locale.

## Configuration (`.env`, jamais commité)

- `GL_DB_KEY` — clé de chiffrement SQLite (obligatoire ; à conserver, sans elle le fichier est illisible).
- `GL_SMTP_*` — envoi réel. **Vide = dry-run** : le mail complet est écrit au journal, rien ne part.
- `GL_FROM` — adresse expéditrice ; `GL_BAILLEUR_EMAIL` — destinataire unique des liens de connexion.
- `GL_TOTP_SECRET` — second facteur optionnel (base32), demandé après le lien magique.
- `GL_TELEGRAM_TOKEN` / `GL_TELEGRAM_CHAT_ID` — alertes (confirmation, litige, échéance, échec d'envoi). Sans eux, tout reste au journal.
- `GL_DB_PATH`, `GL_PORT`, `GL_BASE_URL`, `GL_TICK_MS` — chemins, écoute, URL des liens, cadence du planificateur (1 h par défaut).

Aucun secret dans le dépôt. Nom, adresse et mail du locataire se saisissent dans l'interface.

## Ce que fait l'outil

- Appels mensuels : montant figé (loyer HC + provisions, en centimes), échéance au jour paramétré, lien de confirmation à usage unique, un seul appel par période.
- Cycle : `prepare → envoye → relance1 (J+3) → relance2 (J+7) → litige (J+10, alerte)`, ou `confirme` / `annule` avec motif. Confirmation idempotente, horodatée, canal tracé.
- Échéances dérivées du bail (congé bailleur J-120, fin de bail, régularisation, assurance, anniversaire) avec rappel Telegram. Révision IRL proposée seulement si une clause existe, jamais appliquée d'office.
- Quittance PDF numérotée sur appel confirmé, mention « sous réserve d'encaissement effectif ».
- Journal d'audit en insertion seule, consultable dans l'interface.

## Sécurité

- Base chiffrée au repos (SQLCipher), clé hors dépôt ; ouverture sans clé impossible.
- Cookies de session `HttpOnly`/`SameSite=Lax`, corps limité à 64 ko, CSP sans ressource externe, en-têtes anti-cache-cadre.
- Liens de confirmation : 32 caractères aléatoires, usage unique, expiration 60 jours ; limitation de débit à la connexion et à la confirmation.
- Quittances dans `data/quittances/`, hors dépôt.

## Limites assumées

- Mono-bailleur, mono-bail (le PATCH porte sur le dernier bail).
- Le dry-run ne produit pas de fichier `.eml` : le mail est dans le journal.
- Pas de rapprochement bancaire : la confirmation est déclarative.
- Pas de déploiement fourni : tunnel ou reverse proxy à la charge du bailleur.

## Tests

```sh
npm test
```

59 tests : horloge, montants, machine à états, relances, authentification, confirmation, quittance, chiffrement.
