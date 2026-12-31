# De « la clé est arrivée » à « le site utilise Nebius »

Comptez environ une heure. Rien ici n'est définitif : la dernière section explique comment revenir en arrière.
Ne copiez jamais la clé dans un message, une capture d'écran, Git ou ce dossier.

## 1. Avant la clé

Dans Supabase, vérifiez que `supabase/migrations/202701100001_nebius.sql` est appliquée (liste complète : `docs/LAUNCH.md`, « Owner: apply these migrations »).
Sans elle, le site marche, mais les mots gardés ne s'enregistrent pas, il n'y a pas de Bridge, et chaque traduction est payée à nouveau après un redémarrage.

## 2. La clé sur votre ordinateur

1. Dans Nebius Token Factory, créez une clé.
2. Ouvrez le fichier `.env` à la racine du projet (Git l'ignore) et ajoutez une ligne `NEBIUS_API_KEY=` suivie de la clé. Pas de guillemets, pas d'espaces.
3. Vérifiez que Git ne voit pas ce fichier : `git status --short .env` ne doit rien afficher.

## 3. Vérifier

```sh
node scripts/nebius-go-live.mjs
```

Tapez `yes` quand il le demande. Il envoie trois petits récits inventés, en anglais. Il utilise d'habitude environ 5 000 jetons et s'arrête à 60 000.

Puis notez les prix du jour (gratuit : aucune histoire envoyée, aucun jeton utilisé) :

```sh
node scripts/nebius-prices.mjs
```

**À voir :** `listed` devant chaque modèle marqué `(used by the site)`. Le fichier `docs/nebius/bench/prices.json` reçoit les prix et la date ; ajoutez-le au prochain commit. `MISSING` veut dire que le modèle n'est plus proposé : ne passez pas en ligne, choisissez-en un autre d'abord.

Ce que coûte le budget du jour : avec le modèle de texte à 0,10 $ par million de jetons envoyés et 0,30 $ par million reçus (prix du plan, à confirmer par le script), 300 000 jetons coûtent au plus 0,09 $ par jour, soit moins de 3 $ par mois même si le budget est atteint chaque jour.

**À voir :** six lignes `PASS`, puis `All 6 passed`. Lisez aussi la traduction française affichée à l'étape 3 : l'outil vérifie les mots gardés, pas la qualité de la phrase.

| Ligne en échec | Que faire |
|---|---|
| `1. Key` | La clé est refusée : recopiez-la en entier. Autre code : le réseau ou Nebius ne répond pas, réessayez plus tard. |
| `2. Models` | Un modèle n'est plus proposé. Il faut en choisir un autre dans `server/ai/providers.js`, puis relancer. |
| `3. Translation` | Un mot gardé a été perdu, ou l'explication n'est pas traduite. Relancez une fois. Si cela revient, n'activez pas encore. |
| `4. Word suggestions` | Pas bloquant : l'auteur peut toujours ajouter ses mots lui-même. |
| `5. Closeness` ou `6. The Bridge` | Pas bloquant : aucun Bridge ne s'affichera. Si le message parle de la limite (« limit »), faites l'étape 4. |

## 4. Choisir la limite du Bridge

`SIMILARITY_THRESHOLD` dans `server/bridge.js` vaut 0.55. C'est une supposition.

```sh
node scripts/nebius-scores.mjs
```

Il lit les récits publics du site, demande `yes`, puis montre les paires de récits, de la plus proche à la moins proche.

1. Lisez les deux récits de chaque paire, en partant du haut. Un lecteur comprendrait-il pourquoi ils sont ensemble ?
2. Arrêtez-vous à la dernière paire qui a du sens. La limite est juste en dessous de son score.
3. Changez le nombre dans `server/bridge.js`, dans une branche, avec une pull request. Dans le doute, choisissez plus haut : aucun lien vaut mieux qu'un lien faible.

Refaites-le quand il y aura beaucoup plus de récits.

## 5. Activer sur Render

Render → le service → **Environment**. Ajoutez :

| Nom | Valeur |
|---|---|
| `NEBIUS_API_KEY` | la clé |
| `AI_PROVIDER` | `nebius` (ou rien : la clé suffit) |
| `NEBIUS_DAILY_TOKEN_BUDGET` | facultatif ; un nombre de jetons par jour (300 000 si elle est absente ; `0` = ne rien dépenser) |

N'ajoutez pas `NEBIUS_BASE_URL` : la bonne adresse est déjà dans le code. Enregistrez ; Render redémarre le site en quelques minutes.

## 6. Vérifier le site

1. Ouvrez `/ai`. **À voir :** « Nebius Token Factory » et le nom d'un modèle devant chaque tâche, sans « not set up at the moment ». Si vous voyez ces mots, la clé est absente ou mal écrite, ou `AI_PROVIDER` a une autre valeur que `nebius`.
2. Ouvrez un récit public, choisissez une langue, touchez « Lire en ». **À voir :** « Traduction automatique par … sur Nebius ». Si un message dit que la traduction n'est pas disponible, Nebius n'a pas répondu.
3. Rechargez et recommencez : la réponse doit être immédiate, car elle est enregistrée.
4. Commencez un récit et utilisez la recherche de mots à garder. **À voir :** des questions, jamais des explications. Ne publiez pas ce brouillon.
5. Dans Render → **Logs**, cherchez `nebius_call`. Chaque appel donne la tâche, le modèle, le statut, les jetons et la durée. `ok` est normal. `AI_AUTH` = clé refusée. `AI_BUDGET_SPENT` = budget du jour atteint.
6. Le lendemain, comparez la dépense affichée par Nebius avec ce que vous attendiez.

Un Bridge se prépare à la première visite d'un récit ; il peut prendre quelques secondes, et beaucoup de récits n'en auront pas. C'est voulu.

## 7. Revenir en arrière

- **Tout de suite :** sur Render, mettez `AI_PROVIDER` à `off` et enregistrez. Toute l'IA s'arrête. Les récits, les traductions déjà enregistrées et celles vérifiées par des personnes restent lisibles ; pour le reste, le lecteur a un lien vers Google Translate.
- **Retrouver Google, MyMemory et OpenAI :** il faut annuler la pull request qui les a retirés (bouton « Revert » sur GitHub), puis remettre `AI_PROVIDER` à `legacy` et `OPENAI_API_KEY` si elle a été supprimée.
- **Arrêter la dépense sans rien changer d'autre :** mettez `NEBIUS_DAILY_TOKEN_BUDGET` à `0`.
- **Si la clé a été vue par quelqu'un :** supprimez-la d'abord dans Nebius, puis créez-en une autre.

## 8. Ensuite

- `/try` montre encore des passages provisoires. Il faut de vrais passages, avec une permission écrite (`server/try-passages.json`).
- Aucune langue n'a été notée par un locuteur. Le banc d'essai est prêt : `docs/nebius/bench/README.md`.
- Sur Render, vous pouvez supprimer `OPENAI_API_KEY`, `OPENAI_TRANSLATION_MODEL` et `OPENAI_TRANSLATION_FALLBACK_MODEL` : plus rien ne les lit. Attendez d'être sûr de ne pas revenir en arrière.
