# Journal IRIS 5

## Point de départ — 28 décembre 2026 (UTC+2)

- Dossier vérifié : `E:/story-bridge-iris5` ; branche : `iris-signed-stories` ; état Git initial entièrement propre.
- Commit de départ : `67dddfc486a0e7113f682e693c5be3270675cf91`.
- Aucun accès, lancement ou changement dans `E:/story-bridge`. Aucun changement de branche, fusion, rebase, stash, push ou déploiement.
- Lecture de `AGENTS.md`, du README, des modèles d’histoires, des routes, du stockage fichier, du partage/relecture et de la traduction. L’instruction de rester sur cette branche et de ne pas déployer prévaut sur le guide général de lancement.

## Ce qui existait avant IRIS 5

Application React/Vite et API Express ; récits écrits, audio et images ; brouillons, relecture et publication ; langues, traduction pour le lecteur par identifiant d’histoire et étiquettes automatiques ; historique d’empreintes ; contrôles de propriété et de visibilité ; stockage fichier de développement et adaptateur Supabase ; fonctions sociales et travaux Nebius. Ces éléments sont hérités et ne constituent pas la contribution IRIS 5. Pas de capture vidéo signée, de stockage vidéo ni de reconnaissance Sign-Speak.

## Base installée et mesures initiales

- Node `v24.13.1`. `npm ci --no-audit --no-fund` avec cache `_npm-cache/` : 205 paquets installés, aucune dépendance ajoutée, fichiers de verrouillage inchangés.
- `npm test`, environnement local avec `STORY_SKIP_DOTENV=1` : **318 tests comptés, 313 réussis, 2 échecs, 3 ignorés**, durée 245,676 s. Échecs antérieurs à cette contribution : `accounts.test.js` attendait le dossier ignoré `.test-data/` ; `conversations.test.js` a quitté sur `Fatal process out of memory: Zone` pendant WebAssembly/PGlite. Le nombre 318 est incomplet puisque ce fichier s’est interrompu.
- Sans changer les tests existants : dossier temporaire créé, puis `node --wasm-num-compilation-tasks=1 --test --test-concurrency=1 test/accounts.test.js test/conversations.test.js` : **52/52 réussis**, 26,250 s. Ce paramètre limite la compilation WebAssembly parallèle pour cette machine.
- Build initial : réussi, Vite 8,21 s ; sauvegarde du flux distant désactivée. Aucun accès à la production ; les tests Postgres utilisent PGlite en mémoire.
- Logs locaux ignorés : `_tmp/iris5/baseline-tests.log`, `baseline-recheck.log`, `baseline-build.log`.

## Nouveautés — 28 décembre 2026

- `.env` absent au premier contrôle, puis apparu pendant la session ; exclusion Git vérifiée et clé non vide vérifiée sans afficher sa valeur. La clé n’est pas exportée vers le navigateur et `.env` n’est jamais ajouté au commit.
- Nouveau `scripts/iris5-api-trial.mjs` : expérience séparée et bornée, dépendances natives seulement. Aucun appel de modèle ajouté au serveur de l’application ; une future intégration passera par `server/ai/index.js`.
- Essais réels : modèles listés, avatar généré et téléchargé, délai dépassé en base64, référence de sortie refusée, téléversement puis reconnaissance réussis. Phrase initiale et texte retourné : « Hello, I want to share my story. ». Un seul avatar ; aucune vidéo de personne réelle. Voir [les résultats détaillés](essais-api.md) et les captures expurgées JSON associées.
- Nouveau `test/iris5-api-trial.test.js` : huit tests hors ligne pour les limites d’appels, les refus, les délais, le fichier exact et l’ordre multipart, la validation du fichier, la confidentialité et le contrôle de fuite. Les simulations ne sont pas présentées comme des résultats API.
- Nouveaux documents : ce journal, [PLAN.md](PLAN.md), [essais-api.md](essais-api.md), `essais-api-resultats.json`.

## Petits changements aux fichiers existants

| Fichier | Changement et raison |
| --- | --- |
| `.env.example` | Trois lignes : commentaire serveur et nom `SIGN_SPEAK_API_KEY` avec valeur vide. |
| `scripts/check-dist-secrets.js` | Deux lignes ajustées : vérifier aussi la clé Sign-Speak et refuser son nom dans le bundle client. |
| `README.md` | Courte section pointant vers l’expérience IRIS 5 locale, sa commande et ses limites. |
| `docs/LAUNCH.md` | Note isolée renvoyant à la branche IRIS 5, sans action en production. |

Aucun changement aux écrans, styles, routes, authentification, schéma ou données de l’application. Aucune migration créée ou appliquée. Le stockage local n’a servi qu’aux données synthétiques des tests et à l’avatar d’essai.

## Vérification finale et commit

- `npm run build` : réussi, Vite 5,30 s ; aucune récupération du flux distant.
- `npm test -- --wasm-num-compilation-tasks=1` : **339 tests, 338 réussis, aucun échec, un ignoré**, 214,906 s. Le test ignoré nécessite une clé Nebius ; aucun appel réel à Nebius n’a été lancé. Les huit tests IRIS 5 sont inclus et réussissent.
- `npm run check:dist-secrets` : réussi avec le `.env` local chargé par ce seul contrôleur, sans connexion réseau. Contrôle complémentaire des dix fichiers destinés au commit : aucune valeur secrète trouvée.
- `git diff --check` : réussi. Aucun fichier de dépendances modifié. Pas de tests navigateur : aucun écran ni code client changé.
- Logs ignorés : `_tmp/iris5/final-build.log`, `final-tests.log`, `final-secrets.log`. Les deux échecs initiaux restent documentés ci-dessus ; ils ne sont pas masqués par le résultat final.
- Commit local préparé avec le message `Prepare IRIS 5 signed-story API experiment and plan`, uniquement sur `iris-signed-stories`, sans `.env`, média ni cache. Son identifiant est donné dans le rapport de fin et consultable avec `git log -1` ; le commit de départ ci-dessus isole la contribution.

La prochaine étape est le brouillon vidéo local et sa validation par l’auteur, puis les écrans prévus au plan. Aucun résultat humain ni intégration à l’application n’est revendiqué à ce stade.

## Parcours auteur visible — 28 décembre 2026 (UTC+2)

Départ vérifié au commit `4f050f7a1695ee87ca0aeb073f4719e44ab75048`, dossier `E:/story-bridge-iris5`, branche `iris-signed-stories`, Git propre. Le nouveau prompt autorise les écrans que la préparation excluait. Le plan a été relu et mis à jour : cette étape reste centrée sur l’auteur, sans publication ni parcours lecteur.

### Ajouts isolés

- `server/iris5/{media,store,sign-speak,service,app}.js` : API locale `/api/iris5/*`, fichiers privés, inspection MP4/WebM et durées (y compris MP4 fragmenté et WebM caméra sans durée déclarée), consentement versionné, proposition machine immuable, corrections et approbation par version.
- `scripts/iris5-dev.mjs` : lance uniquement le serveur local (3005) et Vite (5175). Il lit uniquement la clé nécessaire du `.env`, ne démarre aucun connecteur de base ni l’authentification de compte. Les fichiers privés et les accès `@fs` correspondants sont refusés par Vite. Aucun appel Sign-Speak au démarrage.
- `src/iris5/` : nouvelle page `/iris5`, capture fichier/caméra sans microphone, aperçu, accord non coché, états écrits, vidéo ralentie/agrandie, passages cliquables, correction/fusion/suppression, validation et retrait de validation après modification. Réutilisation du Wordmark, des helpers de propriétaire/langue et des classes de formulaires/boutons existants ; CSS neuf limité à `.iris-page`.
- Accès par le secret de propriétaire existant du navigateur, dont seule l’empreinte est enregistrée et vérifiée côté serveur. Aucun brouillon n’est publié, y compris après approbation. Les réponses privées sont `private, no-store`.
- Idempotence enregistrée avant la création de reconnaissance et reprise du même travail ; aucun second envoi facturable tant qu’il est en cours. Limites locales persistantes : trois créations de reconnaissance par jour UTC, dix brouillons, 30 secondes et 10 Mo par vidéo. Aucun achat automatique ni fournisseur de remplacement.
- Suppression locale immédiate de la vidéo et du texte, y compris pendant un envoi ; récupération puis suppression d’un identifiant fournisseur arrivé tardivement. Annulation d’un travail connu en cours et appel `DELETE /files/{file_id}`. Échec, réponse perdue et conservation résiduelle sont distingués honnêtement. Une trace sans contenu permet de réessayer les suppressions connues.
- `test/iris5-signed-stories.test.js` : quatorze tests API/média hors ligne couvrant les refus sans accord, format/taille/durée, accès privé même après approbation, séparation des textes, révision et accord, concurrence, redémarrage, quota, échec, suppression en cours et reprise de suppression.
- `scripts/iris5-browser.mjs` : parcours navigateur hors ligne avec caméra synthétique ; un mode réel séparé protégé par un témoin persistant. `scripts/iris5-local-smoke.mjs` vérifie le vrai lancement local et le refus des chemins de fichiers privés, sans appel fournisseur.
- [Guide pour essayer](ESSAYER.md), [essai réel auteur](essai-auteur-reel.md) et preuve JSON expurgée. Pas de vidéo ni de secret ajoutés au dépôt.

### Raccords aux fichiers existants

| Fichier | Changement limité |
| --- | --- |
| `src/App.jsx` | Une ligne vers l’entrée qui ajoute `/iris5`. Le contrôleur existant reste importé statiquement, pour conserver l’ordre des styles et les routes antérieures. |
| `server/ai/index.js` | Dix lignes pour le point d’entrée Sign-Speak isolé ; tous les appels passent par celui-ci. Les fournisseurs Nebius/legacy gardent leur comportement. |
| `src/locales/en.json`, `fr.json` | Nouvelles clés `iris.*`, anglais et français ; aucun ancien texte remplacé. |
| `test/languages.test.js` | Ajout d’`iris` à la liste existante des espaces de textes anglais/français. Le contrôle de parité en/fr et tous les contrôles des langues préexistantes sont conservés. |
| `README.md`, `docs/LAUNCH.md`, `docs/iris5/PLAN.md`, `essais-api.md` | Mise à jour du périmètre et liens vers le lancement local et les nouvelles preuves. |

Aucun changement aux fichiers de styles existants, routes serveur existantes, authentification, dépendances ou verrouillage. Aucune branche changée, fusionnée ou poussée ; aucun déploiement, aucune migration ni base en ligne. Le seul accès externe fonctionnel est l’essai Sign-Speak explicitement demandé avec l’avatar existant.

### Résultats déjà constatés

Les quatorze nouveaux tests API passent. Le parcours navigateur synthétique a vérifié correction, fusion, suppression, anglais/français, téléphone simulé, clavier et caméra synthétique. Le lancement local et le refus de fichiers privés par Vite passent. L’essai réel a réussi avec un seul traitement `iris.5.glance` : « Hello, I want to share my story. », passage de 0,300 à 2,000 s, puis correction, approbation, modification et suppression distante acceptée. Aucune mesure de précision humaine n’est revendiquée.

Le premier passage de la suite générale a détecté une attente de clés IRIS dans les langues autres qu’en/fr ; la liste existante des espaces bilingues a été étendue. Le premier passage navigateur a aussi révélé une régression d’ordre CSS due au chargement différé du contrôleur d’origine : son import statique a été rétabli, sans changer aucun style général. Ces échecs restent consignés et les suites sont relancées après correction.

### Vérification finale de l’étape auteur

- `npm run build` : réussi (build de validation : 4,01 s ; dernier contrôle avant commit : 3,87 s pour Vite) ; récupération distante du flux désactivée.
- `npm test -- --wasm-num-compilation-tasks=1 --liftoff-only` : **353 tests, 352 réussis, aucun échec, un ignoré**, 175,209 s. L’ignoré reste l’intégration réelle Nebius, non configurée et non appelée. Les 14 nouveaux tests auteur sont inclus.
- Un passage simultané avec les navigateurs avait provoqué quatre arrêts `Fatal process out of memory: Zone` dans d’anciens fichiers PGlite : `messages`, `names`, `notifications`, `share-and-answers` (304 tests comptés, 299 réussis, quatre fichiers interrompus, un ignoré). La relance complète a été faite seule, avec un seul compilateur WebAssembly et sans son optimisation TurboFan. Aucun test retiré, aucun helper de base existant changé. Copie du log d’échec : `_tmp/iris5/visible/parallel-tests-memory-failure.log`.
- `npm run test:browser` : réussi après rétablissement de l’ordre CSS ; contrôles et captures 375/1280 px, zéro erreur JavaScript. Preuves générales : `test-evidence/2026-12-28T10-16-31-169Z/`.
- `node scripts/nebius-browser.mjs _tmp/iris5/visible/nebius-browser` : réussi avec serveur Nebius synthétique et identités de test, sans appel externe.
- `node scripts/iris5-browser.mjs` : réussi, y compris une coupure réseau provoquée pendant la consultation d’état, puis reprise du même travail. Preuves : `_tmp/iris5/visible/offline-s74zve/`. La caméra est synthétique, pas une personne.
- `node scripts/iris5-browser.mjs --real-avatar` : **une seule exécution réelle**, réussie ; neuf échanges HTTP fournisseur dont une seule création de reconnaissance, aucune nouvelle génération. Le texte et les temps retournés, les corrections séparées, le nouvel accord et la suppression acceptée sont dans [la preuve réelle](essai-auteur-reel.md). Le témoin empêche une seconde exécution ; aucun nouvel appel après cet essai.
- `node scripts/iris5-local-smoke.mjs` : réussi ; vrai démarrage de la commande utilisateur, page accessible, API protégée et refus des accès directs aux fichiers privés par Vite, y compris `@fs`. Aucun envoi fournisseur.
- `npm run check:dist-secrets` et contrôle des valeurs secrètes dans les fichiers destinés au commit : réussis. `.env`, données, vidéos et captures restent ignorés. Tous les anciens textes de langue sont inchangés ; seules les clés `iris.*` sont ajoutées.

Les seuls derniers ajustements après l’essai réel concernent la reprise de consultation après une coupure, l’ordre des styles, le contrôle linguistique et des garde-fous de fichiers/logs. Une réponse distante 404 n’est pas présentée comme preuve de suppression, car elle peut aussi désigner un fichier invisible avec la clé actuelle. Ces cas ont été vérifiés sans nouvel appel réel. Les logs et preuves locales sont dans `_tmp/iris5/visible/`.

Commande utilisateur : `node scripts/iris5-dev.mjs`, puis `http://127.0.0.1:5175/iris5`. Le [guide](ESSAYER.md) décrit les gestes et les limites. Pas de publication, de traduction lecteur ni de validation par une personne signante à cette étape. Téléphone testé par émulation Chrome ; aucun appareil physique ni vidéo humaine utilisé. Commit local uniquement, sans `.env` ni vidéo.

## Partage, lecteur et site d’essai — 29 décembre 2026 (UTC+2)

Reprise d’un autre agent. Le lecteur, le partage et l’essai de traductions, écrits mais non enregistrés, ont été relus, testés (39/39) puis committés fichier par fichier.

- **Partage** : deux choix, « vidéo seule » ou « vidéo et mon texte approuvé ». La vidéo seule ne demande ni analyse ni approbation, y compris après un échec ou une limite. Le texte exige l’approbation de la révision en cours ; toute correction enregistrée retire le partage.
- **Lecteur** : vidéo d’abord et grande ; puis « Text checked by the storyteller » et le nombre de passages changés par rapport à la proposition IRIS 5 (un passage gardé seul avec un texte identique compte comme inchangé ; fusion et suppression comptent comme changements).
- **Traductions lecteur** : désactivées par défaut, côté serveur (`translations: false`, route 404) et dans la page. Les tests qui les vérifient les activent explicitement ; aucune assertion retirée.
- **Site d’essai** : `server/iris5/demo.js` et `scripts/iris5-demo.mjs`. Exposition `public` réservée à ce script ; `iris5-dev.mjs` reste local. Limites par variables d’environnement, vérifiées avant tout envoi à Sign-Speak ; visiteur = empreinte salée de l’IP. Fichier Sign-Speak supprimé dès le texte reçu ; balayage horaire des brouillons et fichiers distants de plus de 24 h ; effacement local au démarrage, après demande de suppression distante. `noindex`, `/healthz` avec le commit.
- **Exemple** : une génération et une reconnaissance réelles, détail dans [exemple-long.md](exemple-long.md). Vidéo compressée à 1,4 Mo dans `server/iris5/example/`.
- Affichage du code d’erreur d’un brouillon échoué : il n’était jamais montré, ce qui empêchait de dire qu’une limite était atteinte.

Vérifications : `npm run build` réussi ; `npm test` **377 tests, 376 réussis, 0 échec, 1 ignoré** (intégration Nebius réelle) ; `npm run check:dist-secrets` réussi ; `npm run test:browser` réussi ; `iris5-demo-browser` (320, 390, 768, 1280, 1920 px, anglais et français, clavier, sans clé, faux fournisseur, limite, redémarrage), `iris5-reader-browser`, `iris5-browser` et `iris5-local-smoke` réussis. Lanceur réel démarré sans clé : `/healthz`, redirection, exemple et accès depuis l’adresse du réseau local vérifiés. Aucun déploiement.

## Dernière passe avant le dépôt — 29 décembre 2026 (UTC+2)

- **Exemple** : sous la vidéo, chaque passage en paire « IRIS 5 read » / « The story says » ; mots changés barrés d’un côté, en gras sur jaune de l’autre, avec une légende. Le passage 3 vient d’abord : un mot manquant inverse le sens, et IRIS 5 reste présenté comme un brouillon que ce test d’avatar ne mesure pas. Sur l’exemple seulement, « checked by the Story Bridge team ». Les paires ne sont servies que pour l’exemple ; une histoire de visiteur ne montre jamais le texte machine aux lecteurs, l’auteur garde les deux.
- **Adresse du visiteur** : `CF-Connecting-IP` sur Render seulement, jamais `X-Forwarded-For` ; voir [EN-LIGNE.md](EN-LIGNE.md). Le contrôle d’origine compare l’hôte et ne dépend plus de `trust proxy`.
- **Apparence des pages IRIS 5 seulement** : blanc, vert existant, accent `#FFC83D`, Inter partout, logo inchangé. Accueil : vidéo dans le premier écran, « See an example » en bouton principal, une ligne avec « Details ». Exemple : vidéo grande, passages à côté (≥ 1001 px) ou dessous, passage courant surligné, tap pour lire, sous-titres actifs quand le texte est partagé. Étapes et « environ une minute » pendant l’analyse. Aucun fichier de style des autres pages modifié.
- Vérifié : `npm run build` ; `npm test` **381 tests, 380 réussis, 0 échec, 1 ignoré** (Nebius réel) ; `check:dist-secrets` ; `test:browser` ; `iris5-demo-browser` (premier écran, côte à côte/dessous, 44 px, contraste AA calculé, focus, mouvement réduit, 320 à 1920 px, anglais et français), `iris5-reader-browser`, `iris5-browser`, `iris5-local-smoke`. Captures finales dans `_tmp/iris5/final/`. Aucun nouvel appel Sign-Speak.

## Corrections après un essai réel du site — 29 décembre 2026 (UTC+2)

Petites corrections, sans nouvelle fonction ni appel Sign-Speak.

- **Clavier sur les vidéos** : les contrôles natifs gardent leurs arrêts de tabulation. Chrome place le focus à l’intérieur du lecteur, où `:focus-visible` ne s’applique pas ; le même contour s’affiche avec `:focus` et `:focus-within`. Vérifié par de vraies touches Tab dans Chrome (accueil, exemple, page auteur, histoire partagée), y compris dans les contrôles.
- **Sans clé** : le refus a lieu avant tout appel réseau ; l’envoi n’est plus marqué comme parti et la suppression dit « Rien n’a été envoyé à Sign-Speak ». Un envoi qui a pu partir garde le message incertain. Sur le site d’essai sans clé, l’analyse est refusée par le serveur avant tout envoi, la page le dit avant le choix de la vidéo et propose « vidéo seule » et l’exemple.
- **Échec d’analyse** : la vraie cause d’abord, une seule fois, sans phrase vague avant ; la liste des brouillons affiche un état court et neutre (« Non analysé »).
- **Histoire retirée ou supprimée** : plus de « Toute personne qui a le lien peut regarder ». Avant un partage, la page dit « Non partagé » et ce qui se passerait.
- **Image fixe** : `poster.jpg` de l’exemple (1,2 s, 9 Ko, tirée de la vidéo enregistrée) pour l’accueil et l’exemple. Pour une histoire partagée, le navigateur de l’auteur fait une image de la première seconde (JPEG ≤ 40 Ko, vérifié par le serveur) ; elle est rendue dans la réponse de lecture, jamais à une adresse propre, et disparaît au retrait.
- **Phrase de l’exemple** : « aucun texte n’est partagé avant que la personne qui raconte l’ait vérifié », car une vidéo peut être partagée seule.

Vérifié : `npm run build` ; `npm test` **387 tests, 386 réussis, 0 échec, 1 ignoré** (Nebius réel) ; `check:dist-secrets` ; `test:browser` ; `iris5-demo-browser` (320 à 1920 px, anglais et français), `iris5-reader-browser`, `iris5-browser`, `iris5-local-smoke`.

## Dernières corrections après deux testeurs — 30 décembre 2026 (UTC+2)

- **Lien retiré qui revenait** : chaque partage a sa propre adresse `/iris5/read/<id>/<version>`. La page, l’appel `/api/iris5/reading/<id>/<version>`, la vidéo (`…/<version>/video`) et l’image fixe (dans la réponse) exigent la version en cours. Retrait, suppression ou nouveau partage : les anciennes adresses répondent « non disponible » pour toujours ; une adresse sans version aussi.
- **Conservation** : un seul texte honnête (`iris.retention`, et `iris.trial.retention` sur le site d’essai), le même dans le bandeau, l’accord et la fenêtre de suppression, en anglais et en français. Après une suppression : « suppression demandée à Sign-Speak », jamais « supprimé chez Sign-Speak ».
- **Rechargement** : la liste des brouillons n’était demandée qu’une fois, à l’ouverture ; un brouillon enregistré juste après restait caché jusqu’à une autre action (cause la plus probable du retard de 45 s, non reproduite exactement). Elle est maintenant demandée tout de suite, au retour sur la page et toutes les 5 s tant qu’aucun brouillon n’est ouvert. Le dernier brouillon ouvert est rouvert après un rechargement, y compris pendant une analyse (l’état reprend, rien n’est renvoyé) ; sinon la liste vient en premier avec « Votre brouillon est enregistré. Ouvrez-le ici. »
- **Lecteur lent** : mesuré sur le build de production, site d’essai local, Chrome neuf, 390 px. Avant : 412 Ko de JS non compressé (tout Story Bridge) avant de demander l’histoire ; 1,56 s sans limite, 5,0 s en 4G lente simulée (1,6 Mbit/s, 150 ms, CPU ×4). Après (page `iris5.html` séparée, compression, histoire et réglages demandés au démarrage) : 88 Ko compressés pour le plus gros fichier, 1,54 s sans limite, 2,8 à 3,0 s en 4G lente. Les 15 s observées en ligne n’ont pas été mesurées sur Render ; le réveil d’une instance endormie n’est pas couvert par ce changement. Pendant l’attente : « Ouverture de l’histoire. Cela peut prendre quelques secondes. »
- **Petits points** : analyses restantes (pour ce visiteur aujourd’hui et pour le site) affichées avant l’envoi, deux nombres seulement ; « environ 30 secondes » pendant l’analyse ; étape en cours surlignée avec `aria-current="step"` ; fichier refusé : l’alerte seule ; analyse terminée sans signe trouvé : état propre (« Aucun signe trouvé »), sans réessai ; message de suppression effacé au nouveau brouillon ; passage de moins de 0,5 s avec plus de 3 mots signalé, rien n’est retiré ; temps écrits `0:00.30 – 0:01.87` partout ; rien en anglais ni « Version locale » pendant le chargement.
- **Sous-titres (item 14)** : non reproduit comme un clic perdu. Chaque clic bascule bien. Les sous-titres sont déjà actifs au chargement et rien ne s’affiche avant le premier passage : le premier clic les a probablement désactivés sans effet visible. Pas de changement.

