# Spécifications techniques — Gestion locative LMNP

Version 0.1 — 2026-12-18 — statut : **à valider**

Complète `BRIEF.md`. Les règles de droit citées ont été consultées le 2026-12-18 ; chacune est centralisée dans `src/regles/` avec sa source, son trimestre d'application et un test de non-régression.

## 1. Architecture — retenue : tout en local, accès par tunnel privé

Décidé le 2026-12-18. L'application tourne sur la machine always-on du bailleur, en local, derrière un tunnel privé à URL stable (Tailscale Funnel, hôte `*.ts.net`) qui sert uniquement deux usages : le tableau de bord du bailleur et la page de confirmation du locataire.

Composants : un seul processus Node.js 22 (Express) qui sert l'UI statique, l'API et le planificateur interne (création des appels, relances, rappels d'échéances), une base SQLite chiffrée en WAL, un rendu de mail et un client SMTP du service transactionnel retenu. Un service `launchd` redémarre le processus au boot et en cas de crash. Sauvegarde quotidienne chiffrée vers un disque externe, plus une copie hors machine.

Conséquences assumées : la disponibilité dépend de la machine (une coupure = envoi retardé, rattrapé au redémarrage par le planificateur, qui rejoue les tâches échues non faites) ; l'URL publique du tunnel est fixe, elle est indispensable pour des liens de confirmation stables ; aucune donnée ne sort de la machine hors envoi SMTP et sauvegarde chiffrée.

## 2. Modèle de données (SQLite, chiffrée)

Toutes les tables portent `created_at`, `updated_at`, et `bail_id` en cascade.

**locataire** — `id`, `nom`, `prenom`, `email`, `telephone`, `date_entree`, `date_sortie`, `consentement_confirm_le`.

**bail** — `id`, `locataire_id`, `adresse`, `complement`, `code_postal`, `ville`, `surface_m2`, `nb_pieces`, `meuble` (bool, toujours vrai ici), `type_bail` (`1_an` | `9_mois_etudiant`), `date_debut`, `date_fin_prevue`, `loyer_hc`, `provisions_charges`, `periodicite` (`mensuelle`), `jour_echeance` (1-31), `depot_garantie`, `clause_revision` (bool), `irl_trimestre_reference` (`2026-T2`…), `irl_valeur_reference`, `statut` (`actif` | `preavis` | `termine`), `irc` (indice de référence des charges, facultatif).

**appel** — `id`, `bail_id`, `periode_debut`, `periode_fin`, `date_echeance`, `montant_hc`, `montant_charges`, `montant_total` (généré), `libelle`, `statut`, `date_envoi`, `email_message_id`, `date_confirmation`, `canal_confirmation` (`lien` | `mail` | `saisie`), `confirme_par`, `notes`. Contrainte d'unicité `(bail_id, periode_debut)`.

Machine à états : `brouillon → envoye → relance_1 → relance_2 → confirme`, et `→ litige` (à J+10 sans confirmation) `→ annule` (avec motif obligatoire). `confirme` est terminal, sauf réouverture manuelle tracée au journal.

**relance** — `id`, `appel_id`, `niveau` (1|2), `date_envoi`, `email_message_id`.

**quittance** — `id`, `appel_id`, `date_generation`, `chemin_pdf`, `envoyee_le`.

**echeance** — `id`, `bail_id`, `type`, `date_cible`, `date_rappel`, `statut` (`a_venir` | `notifiee` | `traitee` | `ignoree`), `payload` (JSON), `notes`.

**journal** — `id`, `ts`, `acteur` (`bailleur` | `systeme` | `locataire`), `action`, `entite`, `entite_id`, `details` (JSON). Insertion seule, jamais de mise à jour.

**parametres** — `cle`, `valeur` (JSON) : mode d'envoi, délais de relance, emails de notification, jours de rappel.

Tous les montants sont en **centimes** (entier), jamais en flottant. Dates civiles en `AAAA-MM-JJ`, horodatages en ISO 8601 UTC (`YYYY-MM-DDTHH:MM:SSZ`).

## 3. Règle d'or du calcul

Chaque appel est figé au moment de l'envoi : montant, période, échéance sont recopiés dans `appel` et ne dépendent plus du bail. Changer le loyer ne réécrit jamais l'historique ; la modification du bail crée une ligne dans `journal` et ne s'applique qu'aux appels non envoyés.

Montant de l'appel = `loyer_hc` + `provisions_charges` du bail, arrondi au centime. Aucun prorata automatique en v1 : la mise en place ou la sortie en cours de mois produisent un appel à ajuster manuellement, avec alerte.

## 4. Échéancier et règles de droit

| Échéance | Date cible | Rappel | Source |
|---|---|---|---|
| Appel mensuel | `jour_echeance` du mois, ramené au dernier jour si le mois est plus court | J-3 | Usage contractuel |
| Révision annuelle du loyer (**inactive ici, pas de clause**) | Date anniversaire du bail (ou date prévue à la clause) | 2027-07-01, rappel J-60 | [service-public F13723](https://www.service-public.gouv.fr/particuliers/vosdroits/F13723), [F1311](https://www.service-public.gouv.fr/particuliers/vosdroits/F1311), [ANIL](https://www.anil.org/votre-besoin/louer/le-loyer/modalites-de-revision-du-loyer-en-cours-de-bail/) |
| Fenêtre d'envoi du congé bailleur | de J-180 à J-90 avant échéance (préavis 3 mois, bail meublé) | J-120 | [service-public F929](https://www.service-public.gouv.fr/particuliers/vosdroits/F929), [ANIL (fin de bail meublé)](https://www.anil.org/votre-besoin/louer/type-de-location/location-meublee/fin-du-bail/) |
| Préavis locataire (congé du preneur) | 1 mois en meublé à compter de la réception | immédiat | [service-public F1168](https://www.service-public.gouv.fr/particuliers/vosdroits/F1168) |
| Restitution du dépôt de garantie | 1 mois maximum après remise des clés en meublé | J+30 | Loi n° 89-462 du 6 juillet 1989, art. 25-4 |
| Régularisation annuelle des charges | Date anniversaire du bail | J-30 | Décret n° 87-713 du 26 août 1987, annexe |
| Justificatif d'assurance du locataire | Chaque anniversaire | J-30 | Loi n° 89-462, art. 7 g) |
| Déclaration LMNP (millésime N-1) | Mai-juin (campagne 2031-SD) | J-15 | Campagne déclarative annuelle |

**Révision IRL — calcul et garde-fous.**

**Le bail de référence n'a pas de clause de révision (voir `BAIL.md`) : la révision est donc inactive.** Le 1er juillet reste un jalon d'échéance, l'outil rappelle l'anniversaire, affiche « pas de clause de révision : aucune hausse possible » et signale qu'il faut l'inscrire dans le prochain bail. Le calcul ci-dessous ne s'active que si `clause_revision = vrai`.

Plafond = `loyer_hc × (IRL_trimestre_de_référence_année_N / IRL_trimestre_de_référence_année_de_signature)`, quatre décimales, arrondi au centime. L'IRL retenu est celui publié par l'INSEE pour le trimestre de référence du bail, **dans sa dernière valeur publiée avant la date anniversaire**. L'outil :

1. refuse la révision si le bail n'a pas de clause de révision ;
2. refuse une deuxième révision dans les 12 mois ;
3. bloque l'action tant que l'IRL du trimestre n'est pas publié, puis rappelle à la publication ;
4. n'applique jamais la révision rétroactivement : si la date anniversaire est passée sans action, la révision prend effet à la date d'envoi du courrier ;
5. affiche côte à côte l'ancien loyer, le plafond, le nouveau loyer et l'IRL utilisé.

Si le logement est en zone encadrée (Paris, Plaine Commune, Est Ensemble, Montpellier, Bordeaux, Lyon, Lille…), l'outil signale que le loyer révisé doit rester sous le loyer de référence majoré et laisse la vérification au bailleur (hors périmètre v1, l'API de l'encadrement n'est pas ouverte).

## 5. Flux d'envoi et de confirmation

1. **J-3** : tâche planifiée → création des appels dus en `brouillon` + notification au bailleur (mode assisté) ou envoi direct (mode auto).
2. **Envoi** : rendu d'un gabarit `appel.eml` (période, détail, échéance, lien, mentions quittance) → SMTP → écriture de `date_envoi` + `email_message_id` → statut `envoye`.
3. **Confirmation** : lien `https://<app>/c/<jeton>` ; jeton = `base64url(appel_id.hmac_sha256(appel_id|periode|exp))`, **expiration 45 jours**, usage unique. La page affiche le récapitulatif et un bouton « Je confirme avoir réglé ». Re-cliquer ne crée pas de doublon.
4. **Contrôle quotidien** : J+3 → relance 1, J+7 → relance 2, J+10 → `litige` + alerte franche au bailleur.
5. **Quittance** : sur `confirme`, génération PDF (numéro d'appel, bail, période, montant, mention « quittance valant reçu, sous réserve d'encaissement effectif ») — téléchargeable, jamais envoyée automatiquement en mode assisté.

Envois : service transactionnel gratuit retenu pour la mise en service — **Brevo ou Resend, à trancher selon le domaine disponible** ; adresse d'expédition dédiée `gestion@<domaine>`, `Reply-To` vers la boîte réelle du bailleur, SPF, DKIM et DMARC du domaine configurés avant mise en production. La clé d'API est saisie par le bailleur dans le fichier de configuration local, jamais commitée.

## 6. Rappels au bailleur

Notification (Telegram par défaut, mail en secours) à chaque échéance de la §4 et à chaque événement : appel créé si mode assisté, confirmation reçue, relance envoyée, litige, échec d'envoi. Un digest du lundi récapitule les 15 jours à venir ; un récapitulatif annuel donne les totaux loyers et charges pour la déclaration.

## 7. Interface

Six écrans, mobile d'abord : tableau de bord (échéances imminentes, appels en attente, appels en litige), fiche bail, liste des appels avec filtres, fiche appel (chronologie + actions), formulaire de bail, réglages. Le locataire ne voit qu'une page publique de confirmation, sans aucune autre donnée du bail.

## 8. Sécurité et RGPD

- Base SQLite chiffrée au repos (SQLCipher, clé en trousseau macOS) sur un disque chiffré par FileVault ; sauvegardes chiffrées (age ou GPG) vers disque externe et copie distante chiffrée.
- Tableau de bord et page de confirmation joignables uniquement via le tunnel à URL stable ; certificat TLS du tunnel.
- Authentification du bailleur : magic link à usage unique sur son adresse, session par cookie `HttpOnly` `Secure` `SameSite=Lax`, 30 jours révocable, option TOTP ; limitation de débit sur les routes d'authentification et sur la page de confirmation.
- Un seul compte : pas de RLS ; chaque requête du tableau de bord vérifie la session, et la page de confirmation n'accède qu'à l'appel porté par le jeton.
- En-têtes de sécurité (CSP stricte, `X-Frame-Options`, HSTS via le tunnel), pas de CDN tiers dans l'UI.
- Conservation : après fin du bail, conservation 5 ans (prescription et obligations fiscales), puis anonymisation du locataire sur demande.
- Journal d'audit consultable, purge automatique des jetons expirés, rotation de la clé de signature documentée.
- Restauration de sauvegarde testée une fois avant mise en service, puis une fois par an.

## 9. Découpage et recette

| Lot | Contenu | Recette |
|---|---|---|
| L1 | Modèle de données, saisie du bail, authentification | Un bail complet se crée, un magic link ouvre la session, une requête sans session est refusée |
| L2 | Génération des appels, calcul des montants, calendrier | Appels du mois corrects sur 12 mois glissants, y compris mois courts et changement d'heure |
| L3 | Envoi, confirmation par lien, relances | Mail reçu, confirmation horodatée, double clic sans doublon, relances aux bons jours |
| L4 | Quittance PDF, historique, journal | Quittance conforme téléchargeable, chronologie complète |
| L5 | Rappels d'échéances et calcul de révision IRL | Chaque rappel aux bonnes dates, plafond IRL exact sur jeux de test officiels |
| L6 | Digest, récapitulatif annuel, durcissement sécurité | Envois en spam-assassin < 2, revue sécurité passée |

Un jeu de données de test à dates fictives permet de rejouer un bail complet en une minute.

## 10. Ce que l'outil ne fait pas

Vérifier la validité juridique d'un congé, expertiser un montant de charges, contrôler l'encaissement réel, gérer l'encadrement des loyers, produire la liasse LMNP, signer électroniquement.
