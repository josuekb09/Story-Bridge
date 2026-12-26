# Journal de nuit

Plan suivi : `docs/nebius/night-plan.md`. Une ligne par décision, la plus récente en bas de chaque phase.

## Phase 0 : départ — terminée

- La PR 8 (réactions) est fusionnée et en ligne (`main` = `450cd23`).
- Chiffres de départ : build correct ; 224 tests, 223 réussis, 0 échec, 1 ignoré (il demande la clé Nebius) ; secrets corrects ; 111 contrôles de navigateur réussis.
- `/verify` ne démarre pas sur cet ordinateur (`WTREE_UNAVAILABLE`, probablement à cause des grosses vidéos non suivies). J'utilise les contrôles du projet à la place.
- Il y a 176 fichiers non suivis ; ils restent où ils sont.

## Phase 1 : notifications — terminée

Branche `night/1-notifications`. Une cloche, des notifications sur le téléphone et des e-mails.

Décisions :
- La cloche ouvre une page `/notifications` plutôt qu'un petit menu : plus lisible sur un téléphone, et c'est aussi l'adresse des notifications.
- Un seul accès aux données pour les nouvelles tables (`server/tables.js`), le même pour Supabase et pour le stockage local. Les phases suivantes l'utilisent.
- Toutes les migrations tournent maintenant dans un vrai Postgres en mémoire (PGlite), dans l'ordre et deux fois. `202611080004_storyteller_profiles.sql` ne supporte pas une deuxième exécution. Elle est déjà appliquée, je ne l'ai donc pas modifiée ; le test ne l'exécute qu'une fois et le dit.
- Le jour d'envoi est réservé dans la base avant l'envoi. Après une panne, un message peut être perdu, mais jamais envoyé deux fois.
- Un récit réservé aux membres n'est jamais nommé, même à son auteur ; les réactions à ce récit ne créent donc pas de notification.
- Un événement non lu de plus de 3 jours n'est plus envoyé. Les notifications sont effacées après 90 jours.
- L'adresse d'un téléphone n'est acceptée que si elle appartient à Google, Apple, Mozilla ou Microsoft.
- Si une autre personne se connecte sur le même navigateur, l'abonnement précédent est supprimé.

Limites :
- Rien n'a été envoyé pour de vrai. Le service de notification du téléphone est simulé dans les tests : il faut essayer sur un vrai téléphone.
- Quand le serveur gratuit dort, un message attend son réveil.
- Les boutons « Sign out », « Edit profile », etc. du profil étaient déjà en anglais seulement.

## Phase 2 : petits messages sous un récit — terminée

Branche `night/2-messages`. L'auteur accepte ou refuse chaque message avant que les autres le voient.

Décisions :
- 3 messages par personne et par récit, 10 par jour et par compte.
- Seulement sous les récits que tout le monde peut lire, pas sous ceux réservés aux membres.
- Une personne refusée ou bloquée n'en est pas informée : son message garde le texte « Seuls vous et l'auteur voyez ce message ». Cela évite les disputes.
- Bloquer retire aussi les messages de cette personne sous tous les récits de l'auteur. On peut débloquer dans le profil.
- Quand l'auteur désactive les messages, ils sont tous masqués, puis reviennent s'il les réactive.
- Les messages signalés ont leur propre liste dans la page d'administration. L'e-mail à l'administrateur ne contient pas le texte du message.
- Un message masqué par un administrateur ne peut pas être réaffiché par l'auteur.

Limite : le détecteur de liens reconnaît les adresses courantes, pas toutes les façons de les cacher.

## Phase 3 : partager un récit, et son jumeau — terminée

Branche `night/3-share-and-twin`.

Décisions :
- L'image est dessinée dans le navigateur ; rien n'est envoyé. L'auteur du partage choisit la phrase et le mot expliqué.
- Image, WhatsApp et « Répondre par votre récit » n'apparaissent que si une personne non connectée peut ouvrir le récit.
- Le lien entre deux récits est enregistré avec le brouillon, et montré quand les deux récits sont publics. S'il ne peut pas être enregistré, le récit l'est quand même.
- Le premier auteur est prévenu une seule fois, sans nom.
- « Un récit d'ailleurs » s'appelle maintenant « Votre récit a un jumeau » (ou « Ce récit a un jumeau » pour les autres).
- Aperçus de liens : les photos étaient envoyées en WebP, que WhatsApp peut ne pas afficher. Elles sont maintenant servies en JPEG 1200 × 630 (`/api/stories/:id/preview.jpg`). Sans photo, c'est l'image JPEG du site.

Vérifié : 9 écritures (latin étendu, guèze, arabe, n'ko, tifinagh, adlam, vaï, chinois, mots très longs), textes courts et longs, dans les deux formes ; aucune ligne ne dépasse.

Limites :
- L'écriture des images dépend des polices de l'appareil pour les écritures non latines : un vieux téléphone peut montrer des carrés vides.
- Les pages de cultures gardent leur aperçu en WebP.
- L'aperçu n'a pas été essayé dans WhatsApp lui-même.

Défaut ancien corrigé : si un récit était publié ou retiré pendant le chargement de la liste publique, l'ancienne liste restait affichée jusqu'à 30 secondes, et pouvait remplacer la copie de secours. Un test le vérifie.

## Pull requests et contrôles

| Phase | Pull request | Tests (réussis / ignoré) | Contrôles navigateur | CI |
|---|---|---|---|---|
| 1 | 9 | 245 / 1 | 141 | réussie |
| 2 | 10 | 257 / 1 | 163 | réussie |
| 3 | 11 | 265 / 1 | 188 | réussie |
| 4 | 12 | 272 / 1 | 214 | à vérifier |
| 5 | 13 | 275 / 1 | 247 | à vérifier |

Le test ignoré demande la vraie clé Nebius.

## Phase 4 : des personnes vérifient les traductions — terminée

Branche `night/4-checkers`.

Décisions :
- Une personne ne peut vérifier que vers les langues de son profil, et doit d'abord proposer son aide (profil ou page `/checkers`).
- Seulement pour les récits que tout le monde peut lire.
- Une version par personne, par récit et par langue. S'il y a plusieurs versions acceptées, la plus récente est montrée.
- Deux questions à chaque envoi, jamais cochées d'avance : afficher mon nom, et utiliser ma version pour mesurer les traductions automatiques.
- Les mots gardés sont vérifiés pendant l'écriture. Un mot changé est signalé, sans bloquer.
- Si le texte ou la langue du récit change, la version n'est plus montrée comme vérifiée. Changer seulement le titre ne l'enlève pas.
- Une version ne peut pas contenir plus de liens que le récit.
- Modifier une version acceptée la remet en attente (sauf personne de confiance) ; pendant ce temps, les lecteurs revoient la traduction automatique.
- Retirer sa confiance à une personne ne retire pas ses versions déjà acceptées.
- L'export ne contient aucun nom. Il indique que l'auteur du récit n'a PAS été consulté : il faut lui demander avant d'utiliser son texte dans le banc d'essai.

Problème : une fois sur quatre, quatre contrôles du navigateur ont dépassé 10 secondes. Cause probable, non prouvée : trop de pages ouvertes en même temps sur cet ordinateur. Le script en lance maintenant 6 à la fois ; aucun contrôle ni délai n'a changé.

Limites :
- Aucune vraie personne n'a encore vérifié une vraie traduction. Les versions des tests sont inventées.
- La page d'administration reste en anglais.

Corrigé ensuite sur les bonnes branches : en ouvrant `/notifications` (phase 1) ou `/checkers` (phase 4), l'adresse devenait `/` ; recharger la page ramenait à l'accueil. Les branches suivantes contiennent la correction.

## Phase 5 : interroger un aîné — terminée

Branche `night/5-elder`. Page `/ask`. Aucune migration, aucune IA.

**À relire par vous : les 30 questions, en anglais et en français**, dans `src/lib/elder-questions.js`. Quand elles vous conviennent, mettez `ELDER_QUESTIONS_REVIEWED` à `true`. En attendant, la page fonctionne mais les moteurs de recherche sont priés de ne pas la montrer.

Décisions :
- Les questions vouvoient la personne. Dans beaucoup de familles on dit « tu » : à vous de voir.
- Les autres langues de l'interface voient les questions en anglais.
- La reconnaissance vocale du navigateur est coupée ici : Chrome envoie la voix à Google. Elle reste active pour les récits ordinaires, comme avant.
- Le nom de la personne va dans le champ « People » du récit. Il est donc visible par ceux qui voient le récit ; la page le dit.
- Changer « qui peut écouter » efface l'accord : il faut le redemander. Élargir le public plus tard, dans le formulaire, affiche un rappel.
- L'accord lui-même n'est pas enregistré sur le serveur ; seule la case habituelle « j'ai la permission » l'est.

Défaut ancien corrigé, pour tous les enregistrements : au-delà de 10 Mo, l'enregistrement entier était jeté à la fin. Il s'arrête maintenant juste avant la limite et garde tout. La qualité demandée est de 64 kbit/s, soit environ 20 minutes ; certains navigateurs peuvent ignorer ce réglage, donc s'arrêter plus tôt.

Limites :
- Pas essayé avec un vrai micro ni sur un vrai téléphone : le navigateur de test fournit un son artificiel.
- L'enregistrement reste dans la page jusqu'à la sauvegarde ; fermer la page le perd (comme avant, et c'est écrit).
- Le formulaire de partage lui-même est encore en anglais seulement.
