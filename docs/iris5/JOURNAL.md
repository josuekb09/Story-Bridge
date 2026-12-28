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
