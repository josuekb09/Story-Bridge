# Site d’essai IRIS 5 sur Render

Service **séparé** et gratuit, pour le jury. Il ne remplace pas `story-bridge.onrender.com` et ne touche ni à `main`, ni à Supabase, ni aux comptes. Rien n’a été déployé par l’agent : ces réglages sont à saisir par le propriétaire.

## Ce que lance le service

`node scripts/iris5-demo.mjs` : un seul serveur pour la page compilée (`dist/`) et l’API `/api/iris5/*`. Il ne charge pas la base Story Bridge, les comptes ni les routes sociales (vérifié par `test/iris5-demo.test.js`). Toute autre adresse renvoie vers `/iris5/start`. C’est le seul script qui accepte des visiteurs extérieurs ; `scripts/iris5-dev.mjs` reste limité à `127.0.0.1`.

- Première page `/iris5/start` : « See an example » et « Try with your own video ». Aucun compte.
- Exemple `/iris5/example` : enregistré dans `server/iris5/example/`, il fonctionne sans clé et après redémarrage. L’étiquette indique que la personne qui signe est l’avatar de Sign-Speak.
- Vidéo personnelle : même accord qu’en local, brouillon privé au navigateur. Une histoire partagée s’ouvre seulement par son lien, `/iris5/read/<id>/<version>` : chaque partage a sa propre adresse, et un retrait, une suppression ou un nouveau partage rend les anciennes pour toujours « non disponibles » (une adresse sans version aussi). Aucune liste publique. Son image fixe (première image, faite par le navigateur de l’auteur) voyage dans la réponse de l’histoire, sans adresse propre : elle disparaît au retrait. Vidéo, texte et lien sont supprimés de ce site après 24 heures (un redémarrage peut les supprimer plus tôt) et le site demande à Sign-Speak de supprimer sa copie. Sign-Speak dit que des copies peuvent rester jusqu’à 14 jours et les résultats jusqu’à 30 jours ; la suppression n’annule pas un entraînement déjà fait. Le site ne prétend jamais que la suppression chez Sign-Speak est confirmée : il dit « suppression demandée ».
- Page : le site d’essai sert `iris5.html`, qui ne charge que le code IRIS 5 (pas les écrans de Story Bridge), avec compression. Le site principal garde `index.html`, au CSS inchangé.
- Sans clé : la page le dit avant tout envoi. Le visiteur peut enregistrer sa vidéo, la partager en vidéo seule ou voir l’exemple ; rien ne part chez Sign-Speak et la suppression le dit.
- `GET /healthz` renvoie `{ ok, commit, analysis }` (`analysis: "no_key"` si la clé manque). En-tête `X-Robots-Tag: noindex, nofollow`, balise `robots` dans la page et `robots.txt` qui interdit tout.
- Traductions pour les lecteurs : désactivées, côté serveur aussi.

## Réglages Render (New → Web Service)

| Champ | Valeur |
| --- | --- |
| Source | Dépôt `josuekb09/Story-Bridge` |
| Name | `story-bridge-iris5` (libre ; l’adresse sera `https://<name>.onrender.com`) |
| Branch | `iris-signed-stories` |
| Region | Frankfurt (EU Central), la plus proche de l’Afrique du Sud parmi celles de Render |
| Root Directory | vide |
| Runtime | Node |
| Build Command | `npm ci && npx vite build` |
| Start Command | `node scripts/iris5-demo.mjs` |
| Instance Type | Free (512 Mo, disque vidé à chaque redémarrage) |
| Health Check Path | `/healthz` |
| Auto-Deploy | Off ; lancer « Manual Deploy → Deploy latest commit » quand vous le décidez |

`npx vite build` évite volontairement `npm run build`, dont la seconde étape copie le flux public du site principal : inutile ici. Ne pas définir `NODE_ENV=production` pour le build, car Vite est une dépendance de développement. Node 24 est pris dans `package.json` (`engines`).

## Variables d’environnement

| Nom | Valeur | Rôle |
| --- | --- | --- |
| `SIGN_SPEAK_API_KEY` | clé `s8k_sk_…`, marquée secrète | Sans elle, l’exemple et le partage « vidéo seule » marchent ; l’analyse affiche qu’elle est désactivée. |
| `IRIS5_VISITOR_DAILY` | `3` | Analyses par jour et par visiteur (adresse IP, jamais stockée en clair ; voir ci-dessous). |
| `IRIS5_DAILY` | `20` | Analyses par jour UTC pour tout le site. |
| `IRIS5_TOTAL` | `80` | Analyses au total depuis le dernier démarrage. |

`PORT` est fourni par Render. Ne pas ajouter les variables Supabase, Resend, OpenAI ou Nebius : ce service ne les lit pas.

**Clé dédiée recommandée.** Le serveur supprime, toutes les heures, les fichiers d’entrée de plus de 24 heures visibles avec sa clé : c’est ce qui rattrape les fichiers dont la trace locale a été effacée par un redémarrage. Créez donc une clé réservée au site d’essai et, dans Sign-Speak, donnez-lui un quota en secondes d’entrée (par exemple 2 400 s, soit 80 vidéos de 30 s). Ce quota est la seule limite qui survit à un redémarrage.

## Adresse du visiteur

Sur Render, chaque requête publique passe par Cloudflare puis par l’équilibreur de Render. Le serveur lit l’adresse dans `CF-Connecting-IP`, comme le recommande [l’article officiel de Render](https://render.com/articles/host-pocketbase-on-render) : Cloudflare pose cet en-tête et refuse (403, erreur 1000) une requête publique qui l’apporte déjà. `X-Forwarded-For` n’est jamais lu : Cloudflare le complète au lieu de le remplacer, donc ses entrées peuvent être inventées, et sa dernière entrée peut être un proxy commun à tous. Ce comportement s’active seulement avec `RENDER=true`, que Render pose toujours ; ailleurs, aucun en-tête n’est cru et l’adresse de la connexion sert. Une valeur qui n’est pas une adresse IP est ignorée. Ne pas appeler ce service par le réseau privé Render, où l’en-tête n’est pas contrôlé.

## Limites à connaître

- Render Free s’endort après 15 minutes sans visite. Le réveil prend environ une minute et **c’est un redémarrage** : brouillons, liens partagés et compteurs sont effacés. Au démarrage, le serveur demande d’abord à Sign-Speak la suppression des fichiers qu’il connaît encore.
- Le total de 80 et les compteurs quotidiens repartent de zéro à chaque redémarrage ; voir le quota de clé ci-dessus.
- Le fichier envoyé à Sign-Speak est supprimé dès que le texte est revenu. Sign-Speak indique garder les fichiers supprimés jusqu’à 14 jours et les résultats 30 jours ; une suppression n’annule pas un entraînement déjà fait. La page le dit.
- Mémoire : au plus 3 envois simultanés (10 Mo chacun, en mémoire), 6 envois par visiteur et par heure, 40 brouillons et 3 par navigateur.

## Vérifier après un déploiement

1. `https://<name>.onrender.com/healthz` : `ok: true`, le commit attendu, `analysis: "available"`.
2. `/` redirige vers `/iris5/start` ; « See an example » lit la vidéo de 17,9 s et affiche « changed 5 of the 5 passages ».
3. `curl -I https://<name>.onrender.com/iris5/start` montre `X-Robots-Tag: noindex, nofollow`.
4. Une vidéo personnelle courte : accord, analyse, correction, approbation, partage « Video and my approved text », lien ouvert dans une fenêtre privée.

Pour arrêter le site : Render → service → Settings → Suspend (ou Delete). La clé dédiée peut ensuite être révoquée chez Sign-Speak.
