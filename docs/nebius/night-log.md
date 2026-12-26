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
