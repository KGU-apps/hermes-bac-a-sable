# Brief — Gestion locative LMNP (appartement meublé)

Version 0.2 — 2026-12-18 — auteur : agent de veille (kguveille), commanditaire : kg
Statut : périmètre validé, architecture actée le 2026-12-18 (voir `QUESTIONS.md`, section « Décidé »). Reste à traiter avant codage : données du bail (Q6).

## 1. Contexte

Le commanditaire loue meublé son appartement sous le régime LMNP. Il assure seul la gestion : appels de loyer et de provisions sur charges, encaissements, relances, quittances, et le suivi du calendrier du bail (préavis, congé, révision annuelle du loyer par l'IRL, régularisation des charges).

Aujourd'hui, tout repose sur sa mémoire et sa boîte mail. Les oublis coûtent cher : une révision non appliquée à la date anniversaire est perdue pour l'année, un congé envoyé hors délai repousse le bail d'un an, un appel non confirmé n'est détecté qu'au moment de l'impayé.

## 2. Objectif

Un outil qui (1) prépare puis envoie les appels de fonds mensuels au locataire — envoi assisté par défaut, mode automatique disponible en réglage —, (2) trace la confirmation du locataire, (3) alerte le bailleur en cas de non-confirmation, et (4) lui rappelle chaque échéance du bail à l'avance. Tout est historisé : période, montant, date d'envoi, date de confirmation, relances, quittance.

## 3. Utilisateurs

- **Bailleur (admin)** : seul compte. Configure le bail, consulte le tableau de bord, valide les envois, reçoit les alertes et les rappels.
- **Locataire (invité, sans compte)** : reçoit les mails, clique sur un lien unique de confirmation, peut signaler une erreur. Aucun mot de passe à créer.

## 4. Cas d'usage

| # | Cas | Critère d'acceptation |
|---|---|---|
| CU1 | Appel mensuel | À J-3 de l'échéance, l'appel du mois est créé en brouillon avec le montant dérivé du bail ; le bailleur le voit et peut l'ajuster avant envoi. En mode auto, il part sans intervention. |
| CU2 | Envoi | Le mail part avec période, montant détaillé (loyer HC + provisions), échéance et lien de confirmation ; l'heure d'envoi et l'identifiant du message sont enregistrés. |
| CU3 | Confirmation | Le locataire clique le lien → page qui récapitule l'appel → un clic vaut confirmation horodatée. Une confirmation par réponse mail peut aussi être saisie manuellement par le bailleur. |
| CU4 | Relances | Sans confirmation à J+3 puis J+7, relance automatique. À J+10 sans confirmation : statut « litige », notification au bailleur. |
| CU5 | Rappels d'échéances | Le bailleur reçoit un rappel à J-60 pour la révision IRL, J-120 pour la fenêtre de congé, ainsi que pour la régularisation annuelle des charges, le justificatif d'assurance et la déclaration LMNP. Chaque rappel indique la date limite et le texte légal applicable. |
| CU6 | Historique et quittance | Chaque appel est consultable avec sa chronologie complète ; la quittance du mois se génère en PDF une fois l'appel confirmé, et se télécharge depuis la fiche. |
| CU7 | Révision du loyer | L'outil calcule le plafond légal de révision et propose le nouveau loyer à la date anniversaire, avec l'IRL de référence ; le bailleur valide, l'outil produit le courrier de révision. |

## 5. Hors périmètre (v1)

Encaissement réel des loyers (pas de connexion bancaire), signature électronique du bail, états des lieux, comptabilité LMNP et liasse fiscale (l'outil produit seulement les totaux annuels à recopier), multi-biens, multi-locataires sur un même bail, application mobile native, portail locataire avec compte.

## 6. Contraintes

- **Données personnelles** : nom, adresse, mail et historique de paiement du locataire → hébergement UE, chiffrement au repos, minimisation, durée de conservation définie, effacement sur demande.
- **Le dépôt GitHub `KGU-apps/hermes-bac-a-sable` est public** : aucun nom, aucune adresse, aucun montant réel n'y est commité ; les données vivent dans la base, les secrets dans les variables d'environnement.
- **Secrets** : identifiants SMTP et clés de signature hors du dépôt. Le commanditaire les saisit lui-même.
- **Utilisation par une seule personne, depuis un mobile ou un ordinateur**, plusieurs fois par mois : la simplicité d'usage prime sur la richesse fonctionnelle.
- **L'outil assiste, il ne remplace pas un juriste** : les règles de droit sont codées avec leur source et la date de consultation ; toute échéance affichée renvoie à la page officielle.

## 7. Risques

| Risque | Parade |
|---|---|
| Mention légale fausse (préavis, plafonnement) | Règles centralisées dans un module unique, chacune liée à sa source officielle et testée ; affichage de la source à côté de chaque échéance. |
| Mail classé en spam, locataire qui ne reçoit pas | SPF/DKIM du domaine d'envoi, relances, alerte au bailleur, canal de secours Telegram. |
| Base inaccessible ou perdue | Sauvegarde quotidienne chiffrée hors du serveur applicatif, restauration testée une fois. |
| Accès non autorisé au tableau de bord | Authentification forte, sessions courtes, journal d'audit, chiffrement au repos. |
| Le locataire clique le lien d'un autre mois | Jeton lié à l'appel et à la période, expirable, et récapitulatif explicite avant confirmation. |

## 8. Décisions ouvertes

Voir `QUESTIONS.md` : environnement d'exécution, canal de confirmation, fournisseur d'envoi, forme de l'accès, mode d'envoi, données du bail.
