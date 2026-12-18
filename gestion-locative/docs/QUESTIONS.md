# Questions à trancher avant développement

Chaque question a une réponse par défaut ; sans réponse, c'est elle qui s'applique.

**Q1 — Où tourne le traitement ?**
Défaut : **variante B** — interface statique sur GitHub Pages + base et tâches planifiées chez Supabase (région UE, offre gratuite). Alternative : tout en local sur la machine always-on, avec un tunnel privé pour l'accès mobile. Détermine aussi la tenue dans le temps : hébergé = 24/7, local = dépend de la machine.

**Q2 — Comment le locataire confirme-t-il ?**
Défaut : **lien unique dans le mail, un clic vaut confirmation**, page récapitulative sans compte. Variante : confirmation par simple réponse au mail, relevée à la main. Le lien garde une trace exploitable en cas de contestation.

**Q3 — Depuis quelle adresse les mails partent-ils ?**
Défaut : une adresse dédiée sur un domaine que vous possédez, avec `Reply-To` vers votre boîte habituelle, envoyée via un service transactionnel gratuit (Brevo ou Resend) pour éviter le spam. Sans domaine disponible, repli sur l'envoi depuis votre boîte Gmail. Il faudra créer le compte d'envoi et saisir la clé vous-même.

**Q4 — Envoi automatique ou assisté ?**
Défaut : **assisté** — l'appel est préparé, vous validez d'un geste, et le mode auto s'active quand vous êtes à l'aise. Évite qu'un brouillon parte avec un montant faux. Si vous préférez l'automatique intégral dès le départ, dites-le : les appels partent seuls à J-3 et vous êtes notifié.

**Q5 — Forme de l'accès au tableau de bord ?**
Défaut : URL publique avec connexion par lien à usage unique et TOTP. Variante : accès restreint à votre réseau privé (Tailscale), au prix d'une installation sur chaque appareil.

**Q6 — Quelles dates et quels montants pour le bail ?**
À fournir sans données nominatives : date de début, durée (1 an ou 9 mois), date de fin prévue, loyer hors charges, provisions sur charges, jour d'échéance, dépôt de garantie, présence d'une clause de révision et son trimestre de référence IRL, code postal. Vous pourrez tout saisir dans l'interface après livraison ; les fournir ici permet de tester sur des valeurs réelles.

**Q7 — Alertes : canal ?**
Défaut : Telegram (déjà en place côté agent) pour tout événement sensible, digest hebdomadaire par mail. Variante : tout par mail.

**Q8 — Rythme de mise en œuvre ?**
Défaut : lots L1 à L3 en premier (saisie du bail, calcul et envoi des appels, confirmations et relances), livrés et testés avant L4 à L6. Les rappels d'échéances (L5) suivent immédiatement, ce sont eux qui protègent le calendrier.

---

Répondues hors de ce document : RGPD (hébergement UE, minimisation, 5 ans de conservation après le bail), secrets hors dépôt, base en centimes et horodatages UTC, source légale affichée à côté de chaque échéance.
