# Questions et décisions

## Trancher avant développement

**Q6 — Quelles dates et quels montants pour le bail ?**
À fournir sans données nominatives : date de début, durée (1 an ou 9 mois), date de fin prévue, loyer hors charges, provisions sur charges, jour d'échéance, dépôt de garantie, présence d'une clause de révision et son trimestre de référence IRL, code postal. Vous pourrez tout saisir dans l'interface après livraison ; les fournir ici permet de tester sur des valeurs réelles.

**Q7 — Alertes : canal ?**
Défaut : Telegram (déjà en place côté agent) pour tout événement sensible, digest hebdomadaire par mail. Variante : tout par mail.

**Q8 — Rythme de mise en œuvre ?**
Défaut : lots L1 à L3 en premier (saisie du bail, calcul et envoi des appels, confirmations et relances), livrés et testés avant L4 à L6. Les rappels d'échéances (L5) suivent immédiatement, ce sont eux qui protègent le calendrier.

---

## Trancher à la mise en service

**Q9 — Domaine d'envoi et service transactionnel.**
Décidé : adresse dédiée sur un domaine du bailleur, via Brevo ou Resend. Reste à fournir : le domaine et la clé d'API, saisis localement. Sans domaine disponible le jour J, repli temporaire sur l'envoi depuis la boîte Gmail.

**Q10 — URL du tunnel.** Hôte Tailscale Funnel du type `<machine>.<tailnet>.ts.net`, à figer avant le premier envoi : l'URL entre dans les liens de confirmation déjà envoyés.

---

## Décidé le 2026-12-18

**Q1 — Où tourne le traitement ?** → **Tout en local sur la machine always-on**, accessible par tunnel privé. Ni Supabase, ni GitHub Actions.

**Q2 — Comment le locataire confirme-t-il ?** → **Lien unique dans le mail, un clic vaut confirmation**, page récapitulative sans compte. La saisie manuelle reste possible côté bailleur en secours. Le lien garde une trace exploitable en cas de contestation.

**Q3 — Depuis quelle adresse les mails partent-ils ?** → **Adresse dédiée sur un domaine du bailleur**, envoi via service transactionnel gratuit.

**Q4 — Envoi automatique ou assisté ?** → **Assisté** : l'appel est préparé à J-3, le bailleur valide d'un geste. Le mode auto existe en réglage et s'active quand il est à l'aise. Évite qu'un brouillon parte avec un montant faux.

**Q5 — Forme de l'accès au tableau de bord ?** → **URL publique par tunnel privé, connexion par lien à usage unique et TOTP**.

---

Répondues hors de ce document : RGPD (chiffrement au repos, minimisation, 5 ans de conservation après le bail), secrets hors dépôt dans un fichier de configuration local, base en centimes et horodatages UTC, source légale affichée à côté de chaque échéance.
