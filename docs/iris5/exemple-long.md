# Exemple long — 29 décembre 2026

Fait une seule fois avec `scripts/iris5-make-example.mjs` : **une génération, une reconnaissance**. Des fichiers témoins dans `_tmp/iris5/example/` empêchent toute seconde exécution. Aucune vidéo de personne réelle.

## Génération

Texte envoyé, en entier (l’API a accepté sa longueur, aucun raccourcissement) :

> Hello. This is an avatar, not a person. Story Bridge began as a place for written stories. Then we asked why people who sign should not have the same place. Here, the signed video is the original. The storyteller corrects the words and decides who can see them.

Modèle `slg.3.md`, avatar `default-female`. Terminée après deux lectures espacées de 10 s. Durée 17,875 s (17,875 s facturées). MP4 brut : 39 751 080 octets, H.264 720×512 à 40 images/s.

## Compression

`ffmpeg -i avatar-raw.mp4 -an -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -movflags +faststart avatar.mp4` : 1 386 918 octets (1,4 Mo), même cadre, même résolution, même cadence ; couleurs passées de 4:4:4 à 4:2:0 pour la lecture dans les navigateurs. Aucun recadrage : aucun filigrane n’était visible dans les images vérifiées, et rien n’a été retiré. SHA-256 : `435063194645d7465092c671477fefca522312f411e13ef0b02c2c2b68ffe3bf`.

## Reconnaissance du fichier compressé

Modèle `iris.5.glance`, sur le fichier exact stocké dans le dépôt. Texte **réellement renvoyé** :

> Hello, this is a narrator, not one person's story. The bridge starts at the same place for writers. Then we ask why people who sign should have the same place. Here is where the sign video starts. The storyteller chooses the appropriate words and decides what you can see.

| Passage | Temps (s) | Proposition IRIS 5 | Texte vérifié |
| --- | --- | --- | --- |
| 1 | 0,300–3,333 | Hello, this is a narrator, not one person's story. | Hello. This is an avatar, not a person. |
| 2 | 3,500–6,000 | The bridge starts at the same place for writers. | Story Bridge began as a place for written stories. |
| 3 | 6,167–10,667 | Then we ask why people who sign should have the same place. | Then we asked why people who sign should not have the same place. |
| 4 | 10,967–13,467 | Here is where the sign video starts. | Here, the signed video is the original. |
| 5 | 13,767–17,733 | The storyteller chooses the appropriate words and decides what you can see. | The storyteller corrects the words and decides who can see them. |

Les cinq passages diffèrent du script ; le lecteur affiche donc « changed 5 of the 5 passages ». Le texte vérifié est le script d’origine, écrit par l’équipe Story Bridge, découpé sur les temps renvoyés par l’API. Le sens du passage 3 est inversé par la machine (« should have » au lieu de « should not have ») : c’est exactement le genre d’erreur que la personne qui raconte doit pouvoir corriger.

Requêtes : 1 création de génération, 2 lectures, 1 téléchargement ; puis 13 requêtes pour la reconnaissance : 1 téléversement, 10 lectures (fichier puis travail), 1 création de reconnaissance (17,9 s facturées) et 1 suppression du fichier téléversé, acceptée. Preuves brutes ignorées par Git : `_tmp/iris5/example/generate-result.json`, `recognize-result.json`, `avatar-raw.mp4`. La qualité des signes de l’avatar n’a pas été évaluée par une personne signante.
