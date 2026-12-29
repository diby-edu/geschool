# Plan de test complet — une école de A à Z

But : créer une **vraie école de test**, comme un client, et passer par **tous les modules**, du premier
clic jusqu'aux bulletins publiés et à l'Espace Parent payé. On avance **étape par étape** : tu fais,
je vérifie (écrans, base, journal du mouchard), on coche, puis on passe à la suivante.

Légende : **Toi** = ce que tu fais à l'écran · **Moi** = ce que je vérifie ou lance · ⏩ = commande que je
lance pour ne pas attendre (avancer le temps, créer un cours maintenant…).

Règles pendant le test :
- L'école s'appelle par exemple **« Lycée Test Global »** ; tout ce qu'on crée est fictif, sauf les
  numéros de téléphone qui doivent recevoir les SMS (les tiens, ou ceux de proches d'accord).
- Chaque problème est noté (bouton « Signaler » du mouchard, ou message ici) ; je le corrige, on revérifie.
- Rien n'est mis en ligne pendant une étape sans ton « oui, mets en ligne ».

---

## Étape 0 — Préparation
- [ ] **Moi** : installer le **mouchard** (voir en bas) et l'activer pour l'école de test.
- [ ] **Toi** : choisir 3 à 5 numéros de téléphone réels pour recevoir les identifiants (fondateur, un
      professeur, un parent…). Les autres comptes peuvent avoir des numéros fictifs.
- [ ] **Moi** : vérifier le crédit SMS et l'état de la page Technique avant de commencer.

## Étape 1 — Inscription de l'école (comme un client)
- [ ] **Toi** : page publique d'inscription → nom, adresse, ordres d'enseignement (général, technique…),
      modules choisis, compte du fondateur.
- [ ] **Toi** : première connexion du fondateur ; noter le **code école** affiché.
- [ ] **Moi** : école créée, période d'essai, notification « Nouvelle école » dans ta cloche Super Admin.
- [ ] **Toi** (Super Admin) : retrouver l'école dans Établissements, sa fiche, sa santé.

## Étape 2 — Structure de l'école (Paramètres)
- [ ] Année scolaire : création, activation.
- [ ] Trimestres (ou semestres) : dates, arrêt des notes, vérifications, conseil.
- [ ] Ordres d'enseignement, cycles, niveaux (6ème → Tle).
- [ ] Classes (avec effectif max), **salles** (types, équipements, fermetures).
- [ ] Matières, **programme** (heures par semaine et par niveau, coefficients).
- [ ] Barèmes de notes, règles de moyenne, mentions, décisions, matière facultative.
- [ ] **Grille horaire** (heures par jour, pauses).
- [ ] Réglages présence (seuils d'absence, convocation, motifs d'appels non faits) et SMS.
- [ ] **Moi** : la liste « Démarrage » du tableau de bord se coche au fur et à mesure.

## Étape 3 — Le personnel et les droits
- [ ] Fonctions : directeur, censeur, surveillant général, éducateurs, secrétaire, comptable, informaticien.
- [ ] Rôles et droits : décocher/cocher quelques droits, regarder l'**aperçu** du tableau de bord de chaque fonction.
- [ ] Créer chaque membre du personnel, envoyer les **identifiants par SMS**.
- [ ] **Toi** : se connecter avec 2 ou 3 de ces comptes (téléphone) ; vérifier qu'ils ne voient que leurs droits.
- [ ] **Moi** : SMS partis et arrivés (accusés de réception), journal d'audit.

## Étape 4 — Les enseignants
- [ ] Création un par un, puis **import** d'une liste (modèle CSV).
- [ ] Contrat (vacataire / permanent), service hebdomadaire, taux horaire.
- [ ] Comptes et identifiants envoyés ; connexion d'un professeur.

## Étape 5 — Les élèves et les parents
- [ ] Inscription d'un élève à la main (fiche complète, photo, tuteurs).
- [ ] **Import** d'une liste d'élèves avec leurs parents.
- [ ] Groupes (LV2, options) ; un élève dans deux groupes.
- [ ] Changement de classe, élève arrivé en cours d'année.
- [ ] Comptes parents (un parent avec 2 enfants, un enfant avec 2 tuteurs) ; identifiants SMS.
- [ ] Recherche, tri et filtres par classe ; export.

## Étape 6 — Affectations
- [ ] Professeur ↔ classe ↔ matière (volume recopié du programme).
- [ ] Professeurs principaux.
- [ ] **Moi** : écarts avec le programme signalés, aucune classe sans professeur.

## Étape 7 — Emploi du temps
- [ ] Exigences, **découpage des heures** (2+2, cours de 2 h ou 3 h).
- [ ] Génération ; corrections ; salles réelles ; terrain pour l'EPS.
- [ ] Publication ; impression classe et professeur (A4).
- [ ] **Moi** : aucun conflit (professeur, salle, classe), volumes respectés.

## Étape 8 — Abonnement (l'école paie)
- [ ] Choisir les modules, payer en ligne (PayDunya test), reçu frais compris.
- [ ] Acheter un pack de SMS.
- [ ] **Moi** : abonnement prolongé, reçu, notifications école + Super Admin, impossible de payer deux fois.

## Étape 9 — Une journée de cours : l'appel
- [ ] ⏩ **Moi** : créer des cours **qui commencent maintenant** (un cours d'1 h et un cours de 3 h).
- [ ] **Toi** (professeur, téléphone) : appel de l'heure 1, puis de l'heure 2 (reprise des absents) ;
      ⏩ j'avance le cours d'une heure pour ne pas attendre.
- [ ] **Toi** : un appel **sans réseau** (mode avion), puis retour du réseau.
- [ ] **Toi** (vie scolaire) : présences du jour, absences, **appels non faits** (une heure sans appel), motif.
- [ ] Justificatif déposé → décidé ; heures justifiées / non justifiées.
- [ ] ⏩ **Moi** : simuler assez d'absences pour franchir le **seuil d'alerte** ; lancer la tâche d'alertes.
- [ ] **Moi** : notifications (vie scolaire, parents payés), rappels « Appel à faire ».

## Étape 10 — Les notes
- [ ] Évaluations (devoirs, interrogations), saisie par le professeur, absents/excusés.
- [ ] Demande de correction de note, décision.
- [ ] Clôture et publication des évaluations ; moyennes provisoires.
- [ ] Dispense d'EPS, matière facultative, élève arrivé en cours de trimestre.
- [ ] **Moi** : recalcul des moyennes à la main sur 2 élèves, comparé à l'écran.

## Étape 11 — Fin de trimestre et bulletins
- [ ] ⏩ **Moi** : avancer les dates du trimestre (arrêt des notes, vérifications, conseil) à aujourd'hui.
- [ ] Arrêt des notes ; vérifications élèves et professeur principal ; matrice.
- [ ] Conseil de classe : appréciations, décisions, mentions.
- [ ] Bulletins : génération, validation, **signature**, **publication** ; impression A4 une page.
- [ ] **Moi** : bulletin = moyennes recalculées, heures d'absence non justifiées, rang.

## Étape 12 — L'Espace Parent
- [ ] **Toi** (parent, téléphone) : enfant fermé 🔒 → payer par PayDunya (test) → enfant ouvert.
- [ ] Second tuteur : voit l'enfant « payé par… », paie l'autre enfant.
- [ ] Onglets : Absences (heures, heure du cours, professeur), Moyennes, Bulletins, Emploi du temps, Notifications.
- [ ] **Moi** : école → élèves activés, réduction sur le prochain abonnement ; Super Admin → encaissé.

## Étape 13 — Alertes, notifications, téléphone
- [ ] Activer les notifications sur 3 téléphones (direction, professeur, parent) ; essai.
- [ ] Vérifier qui reçoit quoi (droits) ; couper un type ; la cloche garde tout.

## Étape 14 — Paie et heures faites
- [ ] Heures faites / sans appel par professeur ; heures supplémentaires d'un permanent ; export.

## Étape 15 — Communication, discipline, divers
- [ ] Annonces (par classe, par fonction) ; messages à la plateforme et réponse.
- [ ] Discipline (incident, sanction, décision).
- [ ] Recherche globale, thème clair/sombre, téléphone (tous les écrans).

## Étape 16 — Super Admin
- [ ] Fiche de l'école, comptes, débloquer/suspendre, se connecter à l'école.
- [ ] Paiements, Espace Parent (prix, paliers, règle de l'école), SMS.
- [ ] **Sauvegarde de l'école** puis **remise** d'une catégorie ; journal.
- [ ] Coupure d'abonnement (⏩ j'avance l'échéance) puis rétablissement par paiement.

## Étape 17 — Bilan et nettoyage
- [ ] **Moi** : rapport final du mouchard (erreurs, lenteurs, signalements), tout corrigé ou noté.
- [ ] Décider : garder l'école de test (démonstration) ou la supprimer, avec ses comptes.

---

## Le mouchard (pendant tout le test)

Ce qu'il relève tout seul, pour l'école de test uniquement :
1. **Erreurs du serveur** (déjà relevées dans la page Technique) — rattachées à la page et à la personne.
2. **Erreurs à l'écran** : une page qui plante, un bouton qui ne répond pas (erreur JavaScript), une
   page « Erreur » ou « introuvable » affichée.
3. **Actions refusées** de façon inattendue (pas les erreurs de saisie normales).
4. **Pages lentes** : plus de 3 s.
5. **Bouton « Signaler »** en bas de l'écran : tu écris ce qui ne va pas, il garde la page, l'heure, le
   compte et la taille de l'écran.

Ce que j'en fais : chaque fois qu'on reprend, je lis le journal, je te dis ce qu'il a vu et je corrige.
Il se coupe à la fin du test.
