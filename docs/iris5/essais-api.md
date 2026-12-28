# Sign-Speak — essais réels du 28 décembre 2026

Ce document conserve les résultats de la préparation. L’étape suivante a fait l’objet d’un unique [essai réel dans la page auteur](essai-auteur-reel.md), consigné séparément.

## Conditions

Exécutés uniquement depuis `E:/story-bridge-iris5`, branche `iris-signed-stories`, avec la clé serveur du `.env` ignoré. Aucune base de production, aucun achat, aucune vidéo d’une personne réelle. Une seule vidéo d’avatar a été générée et réutilisée dans les essais suivants. Les tests à réponses simulées sont séparés et ne constituent pas les résultats ci-dessous.

Documentation officielle consultée : [démarrage](https://docs.sign-speak.com/quickstart.md), [authentification](https://docs.sign-speak.com/authentication.md), [entrées](https://docs.sign-speak.com/guides/inputs.md), [travaux asynchrones](https://docs.sign-speak.com/guides/jobs.md), [limites](https://docs.sign-speak.com/guides/limits.md), [idempotence](https://docs.sign-speak.com/guides/idempotency.md) et [contrat OpenAPI](https://docs.sign-speak.com/openapi.json). API : `https://api.sign-speak.com/v1`, clé secrète v1, authentification Bearer. Aucun essai sur l’ancienne API.

## Résultat constaté

Phrase anglaise envoyée : **Hello, I want to share my story.**

Texte effectivement retourné après reconnaissance : **Hello, I want to share my story.**

Le texte est identique pour cet unique exemple synthétique. Ce résultat ne permet pas de conclure à une précision sur des personnes sourdes, sur un récit long ou sur d’autres langues des signes. La qualité des signes de l’avatar n’a pas été évaluée par une personne signante.

| Opération réelle | Réponse | Temps observé |
| --- | --- | ---: |
| Liste des modèles | 200, 22 modèles | 3,359 s |
| Création avatar `slg.3.md`, `default-female` | 202, en attente | 1,282 s |
| Lecture de l’avatar après 10 s d’attente | 200, terminé | 1,207 s |
| Téléchargement MP4, sans envoyer la clé au stockage | 200, 4 748 495 octets, durée annoncée 2,05 s | 5,809 s |
| Reconnaissance `iris.5.glance`, vidéo en base64 dans JSON | Délai dépassé, aucune réponse HTTP reçue | 30,025 s |
| Vérification en lecture seule des traductions récentes | 200 ; aucun travail dans la fenêtre de cet essai | 0,980 s |
| Recherche en lecture seule de l’avatar créé | 200 ; un résultat dans la fenêtre, même modèle | 2,582 s |
| Reconnaissance par référence directe `output.file_id` de l’avatar | 404 `file_not_found` | 1,164 s |
| Téléversement des mêmes octets, multipart `purpose=input` puis `file` | 201, traitement du fichier | 29,148 s |
| Vérification du fichier après 3 s d’attente | 200, prêt | 0,291 s |
| Reconnaissance avec le `file_id` du fichier téléversé | 202, en attente | 1,601 s |
| Lecture de la reconnaissance après 10 s d’attente | 200, terminée, texte ci-dessus | 0,743 s |

La génération a été constatée terminée 12,510 s après le début de sa création, attente comprise ; ce n’est pas une mesure du seul calcul serveur. Le dernier parcours, téléversement → texte, a pris **44,830 s**, attentes comprises. L’essai initial a commencé à 10 h 30 min 13 s, et le parcours réussi à 10 h 32 min 48 s (Afrique du Sud, UTC+2). Les essais intermédiaires expliquent cet écart ; aucune latence unique de bout en bout n’est revendiquée.

Total de cette session : **11 requêtes API et 1 téléchargement**, dont une génération acceptée, une reconnaissance acceptée, une création de reconnaissance sans réponse et une refusée. Aucun nouvel appel réel après le succès. L’API indique 2,05 secondes facturées pour l’avatar et 2,067 pour la reconnaissance réussie ; elle ne fournit pas de prix monétaire dans ces réponses. Aucun achat ou changement de facturation effectué.

## Modèles effectivement listés

- Reconnaissance active : `iris.5.glimpse`, `iris.5.glance`, `iris.5.view`, `iris.5.gaze`, `slr.4.md`, `slr.4.sm`, `slr.4.xs`, `slr.3.lg`, `slr.3.md`, `slr.3.sm`, `slr.3.xs`.
- Reconnaissance dépréciée : `slr.2.sm`, `slr.2.xs`.
- Génération active : `slg.3.md`, `slg.3.sm`, `slg.3.xs` ; préversion : `slg.3.lg` ; dépréciée : `slg.2.md`, `slg.2.sm`, `slg.2.xs`.
- Autres modèles actifs listés, non essayés : `asr.1`, `tts.1`.

## Script livré et limites

```powershell
node scripts/iris5-api-trial.mjs --run
```

Le script natif Node 24 lit seulement la clé nécessaire dans `.env` et vérifie son exclusion Git. Il liste les modèles, génère une phrase fixe, sauvegarde l’avatar localement, téléverse ces mêmes octets et demande leur reconnaissance. Il ne charge ni l’application, ni les connecteurs de base, ni un fournisseur de remplacement. Sans `--run`, aucun appel.

La version initiale du script a servi à l’essai base64. Des commandes Node séparées ont ensuite vérifié, sans nouvelle génération, la liste des travaux, la référence directe puis le téléversement. La version livrée reprend le chemin multipart qui a réellement réussi ; ses garde-fous ont été vérifiés hors ligne. Le parcours complet n’a pas été relancé après cette adaptation afin de limiter les appels.

Maximum par exécution : une génération et une reconnaissance, 11 requêtes API et un téléchargement ; trois lectures espacées au plus par travail, une lecture pour la validation du fichier, délai HTTP API de 60 s, média limité à 10 Mo. Si le fichier reste en traitement, arrêt explicite. Aucun nouvel envoi automatique après un délai dépassé, refus de crédit ou erreur. Les POST de modèles portent une clé d’idempotence ; une nouvelle exécution constitue toutefois un nouvel essai, pas une reprise. Les identifiants distants et URL signées ne sont ni affichés ni enregistrés dans les rapports. Le fichier téléversé reste chez Sign-Speak selon sa politique ; aucune suppression n’a été demandée.

Preuves expurgées et conservées dans Git : [essais-api-resultats.json](essais-api-resultats.json). Avatar et captures locales détaillées : `_tmp/iris5/2026-12-28T08-30-13-186Z-3b3ab7ba/`, ignoré par Git. Empreinte SHA-256 du MP4 : `92f9b92443b85db99c9f0760bd4c076c1158993b4f1f3f300a224a1820153d0a`. Aucun média réel d’utilisateur n’a servi à ces essais.
