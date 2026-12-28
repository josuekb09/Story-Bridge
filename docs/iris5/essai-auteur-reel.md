# Essai réel du parcours auteur — 28 décembre 2026

Un seul essai de bout en bout, lancé à **12 h 08 min 20 s (UTC+2)** avec l’avatar de la préparation. Aucune nouvelle génération, aucune vidéo de personne réelle. La page et l’API locale ont été pilotées dans Chrome. Le reste des tests utilise des réponses synthétiques clairement séparées.

La vidéo originale a été vérifiée par son SHA-256 avant tout appel : `92f9b92443b85db99c9f0760bd4c076c1158993b4f1f3f300a224a1820153d0a` (MP4, 4 748 495 octets, 2,05 s dans le conteneur).

## Réponse effectivement reçue

Modèle : `iris.5.glance`. Texte : **Hello, I want to share my story.**

Un passage reçu de l’API, sans temps inventé : **0,300 s → 2,000 s**, même texte.

| Requête réelle | Réponse | Temps HTTP |
| --- | --- | ---: |
| Téléversement du fichier | 201 | 42,252 s |
| Vérification du fichier, première lecture | 200 | 0,349 s |
| Vérification du fichier, deuxième lecture | 200 | 0,290 s |
| Création de la reconnaissance | 202 | 0,297 s |
| Lecture du traitement 1 | 200 | 0,256 s |
| Lecture du traitement 2 | 200 | 0,318 s |
| Lecture du traitement 3 | 200 | 0,248 s |
| Lecture du traitement 4 | 200 | 0,279 s |
| Suppression du fichier chez Sign-Speak | 200, suppression acceptée | 0,266 s |

**Neuf requêtes API, une seule création de reconnaissance.** Les temps sont ceux des échanges HTTP, hors attentes de trois secondes et gestes d’interface. Aucun montant monétaire n’a été demandé ni acheté. Aucun autre essai réel de cette étape n’a été lancé.

## Gestes vérifiés dans la page

- Case d’accord initialement vide ; aucune requête fournisseur avant de la cocher.
- Réception et affichage du passage daté ; lecture de la vidéo depuis ce passage.
- Refus de lecture du brouillon et de la vidéo depuis un autre navigateur.
- Correction locale ajoutant « My own correction. », enregistrement, puis approbation explicite.
- Nouvelle correction ajoutant « Another correction. » : accord immédiatement redemandé ; après enregistrement, approbation serveur retirée et proposition machine intacte.
- Français, largeur de téléphone de 390 px, focus clavier visible, ralentissement disponible et agrandissement de la vidéo. Le téléphone était simulé dans Chrome, pas un appareil physique.
- Confirmation de suppression : texte et vidéo locaux retirés ; demande de suppression du fichier acceptée par Sign-Speak. Les délais de conservation résiduelle restent affichés.

L’API a retourné un seul passage pour cet avatar. Fusion et suppression de passages ont été vérifiées avec plusieurs passages synthétiques dans les tests hors ligne. La caméra a été testée avec le périphérique synthétique de Chrome, sans filmer de personne ; un WebM de 3,623 s a été accepté par le contrôle natif du serveur.

Ce résultat valide ce parcours technique pour cet exemple. Il ne mesure pas la précision sur des histoires signées par des personnes et ne constitue pas une validation linguistique humaine.

Preuve expurgée : [essai-auteur-reel.json](essai-auteur-reel.json). Captures locales ignorées : `_tmp/iris5/visible/real-UGyAUg/`, dont `review-passages-desktop.png` et `review-mobile-fr.png`. Le témoin `_tmp/iris5/visible/real-attempt.json` bloque une seconde exécution accidentelle du test réel. Les fichiers privés temporaires de cet essai sont supprimés ; seules des traces de suppression sans texte ni vidéo et les preuves de test subsistent.
