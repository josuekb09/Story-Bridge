# Journal de nuit

Plan suivi : `docs/nebius/night-plan.md`. Une ligne par décision, la plus récente en bas de chaque phase.

## Rapport du matin (27 décembre 2026)

**À faire en premier : sauvegardez le disque `E:`.** C'est un disque externe USB, et il montre des signes de panne. Windows y signale des écritures perdues et des fichiers abîmés depuis le 24 décembre, et demande une vérification complète (`chkdsk E: /F`). Cette nuit, un fichier d'une bibliothèque s'est abîmé tout seul ; je l'ai remplacé par l'original. Le code et l'historique Git sont intacts, et tout mon travail est sur GitHub. **Vos fichiers non suivis (vidéos, enregistrements) ne sont pas sur GitHub.** Copiez-les ailleurs avant de lancer la vérification. Je n'ai pas lancé `chkdsk`. `C:` n'a plus que 2,6 Go libres : il faudra un autre disque ou le cloud.

### 1. Les phases

| Phase | Terminée | Pull request |
|---|---|---|
| 1. Notifications | oui | 9 |
| 2. Petits messages | oui | 10 |
| 3. Partage et récit jumeau | oui | 11 |
| 4. Vérificateurs de langue | oui | 12 |
| 5. Interroger un aîné | oui ; vos questions à relire | 13 |
| 6. Réparer et polir | oui, sauf trois écrans en anglais | 14 |
| 7. Prêt pour la clé | oui ; jamais essayé avec le vrai Nebius | 15 |
| 8. Nebius seulement | préparée, **ne pas fusionner** | 16 |
| 9. Documents de soumission | oui | 17 |
| 10. Relecture finale | oui | corrections dans 9 à 17 |

Les contrôles GitHub des neuf pull requests sont réussis.

### 2. Quoi fusionner

- **La 17 suffit** : elle contient les 9 à 15. Vous pouvez aussi fusionner 9, 10, 11, 12, 13, 14, 15, puis 17, dans cet ordre.
- **La 16 plus tard**, quand la clé marche sur Render. Elle contient toutes les autres : ne la fusionnez pas par erreur.

### 3. Migrations, dans cet ordre

1. `202701110001_notifications.sql`
2. `202701110002_messages.sql`
3. `202701110003_story_answers.sql`
4. `202701110004_checked_translations.sql`

`202701100001_nebius.sql` est déjà appliquée, d'après `nebius-plan.md`. Le site marche sans les nouvelles ; les fonctions restent alors cachées.

### 4. Variables à ajouter sur Render

- Notifications sur téléphone : `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, et `VAPID_SUBJECT` (facultatif).
- E-mails aux membres : `USER_NOTIFY_FROM` (facultatif). **Sans elle, l'adresse de `NOTIFY_FROM` est utilisée.** Si elle et `RESEND_API_KEY` sont déjà sur Render, les e-mails marcheront dès la migration, pour ceux qui les demandent.
- Nebius : `NEBIUS_API_KEY`, `AI_PROVIDER`, et `NEBIUS_DAILY_TOKEN_BUDGET` (facultatif). Suivez `docs/nebius/go-live.md`.

### 5. Décisions que vous pouvez changer

- Accueil : le récit montré est choisi automatiquement (le plus récent avec une photo et au moins 120 caractères).
- Messages : 3 par personne et par récit, 10 par jour ; une personne refusée ou bloquée n'en est pas informée.
- E-mails : au plus un par personne et par jour, 40 par jour en tout.
- Les récits réservés aux membres ne créent aucune notification.
- Une personne de confiance publie sa traduction sans autre accord. L'auteur est prévenu, mais ne peut pas la retirer.
- Les questions aux aînés vouvoient la personne. La page `/ask` reste cachée des moteurs de recherche jusqu'à votre relecture (`ELDER_QUESTIONS_REVIEWED`).
- La phrase de la soumission sur Codex et Claude Code est à relire.

### 6. Ce qui ne marche pas ou n'a pas été testé

- Jamais essayés pour de vrai : notification sur un téléphone, e-mail, aperçu dans WhatsApp, micro, et tout appel à Nebius.
- Partager, Profil et Mes histoires sont en anglais seulement. L'administration aussi.
- La page d'un récit est un peu plus lente (Lighthouse 92 → 88), non remesurée après une correction.
- `docs/lms-submission-text.md` annonce encore 36 langues ; il y en a 35.
- `/verify` ne démarre pas ici ; j'ai utilisé les contrôles du projet.

### 7. Ce qui attend

- **La clé Nebius** : les six contrôles de `scripts/nebius-go-live.mjs`, la limite du Bridge (0,55 est une supposition), la qualité et le coût réels, puis la pull request 16. Le règlement demande que tout passe par Nebius : elle doit être fusionnée avant de soumettre.
- **De vraies personnes** : récits et permissions, passages de `/try`, locuteurs pour noter les traductions, auteurs pour la vidéo. La liste complète est dans `docs/nebius/nebius-submission.md`.
- **Les organisateurs** : la reconnaissance vocale du navigateur est-elle acceptée ? (Chrome envoie le son à Google.)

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
| 4 | 12 | 272 / 1 | 214 | réussie |
| 5 | 13 | 275 / 1 | 252 | réussie |
| 6 | 14 | 275 / 1 | 268, et 57 pour `test:browser` | réussie |
| 7 | 15 | 280 / 1 | 268 | réussie |
| 8 | 16, **ne pas fusionner** | 276 / 1 | 268, et 57 pour `test:browser` | réussie |
| 9 | 17 | 280 / 1 | 268 | réussie |

Le test ignoré demande la vraie clé Nebius. La relecture finale a ajouté un test à chaque branche, en plus de ces nombres.

Deux contrôles GitHub avaient d'abord échoué, à cause des scripts et non du site : un clic avant la fin d'un enregistrement (PR 9), et Google injoignable depuis GitHub (PR 13). Les scripts sont corrigés sur toutes les branches.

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

Défauts anciens corrigés après coup sur cette branche : `/notifications` et `/checkers` (phases 1 et 4) remplaçaient l'adresse par `/` ; le nouvel enregistreur perdait la durée du son et plantait quand le micro était refusé (vu grâce à l'ancienne suite de navigateur).

## Phase 6 : réparer et polir — terminée

Branche `night/6-polish`. Aucune migration.

**`npm run test:browser`** : avant, la commande ne démarrait pas ; une fois démarrée, 9 contrôles réussis et 8 échoués. Maintenant 57 réussis, 0 échoué, en une minute environ. Aucun contrôle supprimé. Adaptés parce que l'application avait changé : la cloche remplace l'ancien lien « Notifications », la liste publique se charge page par page, un vrai petit fichier son remplace du texte, et l'espace sous le contenu est mesuré au lieu d'être lu dans le CSS. Cette mesure a trouvé un vrai défaut : sur un téléphone, les liens du bas étaient cachés sous la barre. Corrigé. Le test `audience.test.js` qui fixait l'ancienne règle CSS vérifie maintenant la nouvelle.

Corrigé en parcourant le site :
- Le lien « Ouvrir dans Google Traduction » affichait `{language}`.
- La recherche ne trouvait que les récits déjà chargés (12 au plus). Elle cherche maintenant dans tous les récits publics.
- Un récit retiré : la page n'avait pas de titre et montrait deux fois la même erreur en anglais. Elle a un titre et un bouton vers les récits.
- « Dernières histoires », sur l'accueil, ouvrait la liste au lieu du récit.
- « Mes histoires » vide était une impasse ; il y a un bouton pour raconter un premier récit.
- La page À propos annonçait 36 langues ; il y en a 35 (30 africaines). Le chiffre vient maintenant de la liste. README et `docs/submission.md` corrigés. **`docs/lms-submission-text.md` dit encore 36 et 31** : je n'ai pas touché à un texte peut-être déjà envoyé.
- Si l'outil d'image ne se charge pas, le récit reste lisible.

Accueil : un vrai récit juste après la photo (le plus récent avec une photo et au moins 120 caractères, sinon le plus long), puis comment ça marche, avec un bouton « Raconter ton premier récit ». Les mots sont ceux de l'auteur, seulement raccourcis. À vous de voir si vous préférez choisir ce récit vous-même.

Accessibilité et vitesse (Lighthouse, téléphone, ordinateur local, liste de test sans photos, médiane de 3 mesures ; avant = `main`) :

| Page | Vitesse avant → après | Accessibilité avant → après |
|---|---|---|
| Accueil | 78 → 82 | 100 → 100 |
| Découvrir | 78 → 85 | 100 → 100 |
| Un récit | 92 → 88 | 100 → 100 |
| Cultures | 91 → 91 | 96 → 100 |

- Les gains de l'accueil et de Découvrir ne prouvent rien : l'ordinateur était plus rapide pendant la deuxième mesure.
- La page d'un récit est un peu plus lente (texte visible à 3,8 s au lieu de 3,3 s) : les nouvelles fonctions ajoutent environ 26 Ko. L'outil d'image se charge maintenant à la demande ; je n'ai pas remesuré après ce changement.
- Contraste : les petites étiquettes couleur argile étaient trop claires (3,7 au lieu de 4,5), y compris sur l'accueil, où Lighthouse ne le voyait pas. Un contrôle de 13 pages ne trouve plus de texte trop clair, ni de bouton sans nom.

Rangement : `REVIEW.md`, `STAGE-2-REVIEW.md`, `TEST-REPORT.md`, `WIRING.md` et l'ancien brouillon du README sont dans `docs/archive/`. `PLAN.md` reste : un script et `AGENTS.md` l'utilisent. Le README passe de 267 à 159 lignes ; les captures sont dans `docs/gallery.md`.

Reste :
- **Partager, Profil et Mes histoires sont en anglais seulement**, même quand le site est en français. C'était déjà le cas ; c'est le manque le plus visible pour un nouveau membre francophone.
- La question sur les e-mails apparaît dès la connexion, comme demandé, donc aussi à une personne qui n'a encore aucun récit.
- Les captures d'écran du README datent du 11 novembre.

## Phase 7 : prêt pour la clé — terminée

Branche `night/7-go-live`. Aucune migration, aucun changement pour les visiteurs.

- `node scripts/nebius-go-live.mjs` : une commande, six contrôles, avec le code du site et trois récits inventés en anglais. Il demande avant de dépenser, ou accepte `--yes`, et s'arrête à 60 000 jetons.
- `node scripts/nebius-scores.mjs` : les scores entre les récits publics, pour choisir la limite du Bridge.
- `docs/nebius/go-live.md` : toutes les étapes, et le retour en arrière.

Décisions :
- Aucun service ancien ne peut répondre pendant ces contrôles : un `PASS` veut donc dire que Nebius a répondu.
- Je n'affiche pas de prix en dollars : `prices.json` n'a pas de prix vérifié. L'outil montre les jetons.

Pas testé : **rien n'a été envoyé au vrai Nebius**. Les deux outils ont été essayés avec un faux serveur, y compris clé refusée, mot perdu, modèle absent et citation inexacte.

## Phase 8 : Nebius seulement — préparée, à ne pas fusionner

Branche `night/8-nebius-only`, à part. **Ne la fusionnez qu'une fois la clé vérifiée sur Render** : sans clé, il n'y aurait plus de traduction, sauf celles déjà enregistrées ou vérifiées par une personne.

Retirés : Google Translate et MyMemory (navigateur et serveur), OpenAI, leurs trois variables et l'autorisation de contacter Google dans la CSP. Le lien « Ouvrir dans Google Translate » reste : rien n'est envoyé tant qu'on ne le touche pas. `test/nebius-only.test.js` échoue si l'un de ces services revient.

Décisions :
- La clé suffit à activer Nebius. `AI_PROVIDER=off` (ou toute autre valeur que `nebius`) coupe toute l'IA sans retirer la clé.
- Si Nebius ne répond pas : version vérifiée par une personne, sinon traduction enregistrée, sinon le message habituel. Une traduction enregistrée d'une **ancienne version** du récit n'est pas montrée : elle pourrait contenir une phrase que l'auteur a retirée.
- Le paquet npm `openai` reste : c'est le client de Nebius, qui parle le même langage. Il n'appelle que l'adresse de Nebius.
- Tests retirés parce qu'ils ne concernaient que les anciens services : `test/read-translate.test.js`, cinq tests du service OpenAI dans `translation-draft.test.js`, un dans `kept-words.test.js`. Ceux sur le passage d'un service à l'autre sont remplacés par « rien d'autre n'est appelé ».

**Question pour les organisateurs :** pendant un enregistrement, la reconnaissance vocale est celle du navigateur. Chrome envoie le son à Google. Ce n'est pas un service appelé par Story Bridge, et `/ai` le dit, mais il faut leur demander si c'est accepté. Elle est déjà coupée pour les enregistrements d'un aîné.

## Phase 9 : documents pour la soumission — terminée

Branche `night/9-submission`, qui part de la phase 7. Documents seulement.

- `docs/nebius/nebius-submission.md` : un tableau dit, pour chaque affirmation, si elle est prouvée ou ce qu'elle attend (la clé, ou des personnes).
- Vidéo : 2 min 35 s, environ 200 mots, deux choses seulement : les mots à garder et le Bridge. La recherche par le sens et le tableau du banc d'essai n'y sont plus.
- Réponses aux questions de Nebius : un brouillon à partir de ce qui s'est vraiment passé, avec des crochets pour ce qui demande la clé.
- La liste de tout ce qui demande un vrai récit, une permission ou un locuteur.

À relire par vous :
- La phrase sur les outils d'IA (Codex avant le concours, Claude Code depuis). Elle doit rester cohérente avec la soumission de novembre.
- Le règlement demande que tout passe par Nebius : la pull request 16 devra donc être fusionnée avant de soumettre.

## Phase 10 : relecture finale — terminée

J'ai relu le nouveau code serveur, les migrations et la page de confidentialité, et cherché des clés dans tous les commits. Les écrans ont été contrôlés par les tests de navigateur, pas relus ligne par ligne une deuxième fois.

Trouvé et corrigé, puis reporté sur toutes les branches suivantes, sans push forcé :
- **Aperçu de lien (phase 3)** : l'image pouvait rester en mémoire un jour après qu'un récit devenait privé. Maintenant cinq minutes. WhatsApp et les autres gardent leur propre copie : nous n'y pouvons rien.
- **Notifications (phase 1)** : la page de confidentialité promet de les effacer après 90 jours, mais cela ne se faisait que si les notifications sur téléphone ou les e-mails étaient configurés. Maintenant toujours, avec un test.
- Les deux contrôles de navigateur instables.

Rien trouvé : aucune clé dans les commits ; chaque nouvelle écriture a un contrôle d'accès et une limite ; aucun récit privé, en attente ou réservé aux membres dans une notification, une image ou un jumeau.

Problème : le premier contrôle de la phase 9 a échoué parce qu'un fichier de `node_modules` était abîmé sur le disque `E:`. Remplacé par l'original (même empreinte que dans `package-lock.json`). Les 548 fichiers suivis sont identiques à Git, et `git fsck` ne trouve aucune erreur.
