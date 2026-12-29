# Essayer le parcours auteur IRIS 5

Cette version est un **prototype expérimental local**, en ASL uniquement. Choisir une vidéo, la filmer, obtenir un texte anglais et le corriger ne publie rien. Même après « J’approuve ce texte », le brouillon reste privé et ne rejoint pas les histoires Story Bridge.

## Ouvrir la page

Dans PowerShell, depuis ce dossier uniquement :

```powershell
cd E:/story-bridge-iris5
node scripts/iris5-dev.mjs
```

Ouvrir **http://127.0.0.1:5175/iris5**. Garder le terminal ouvert ; `Ctrl+C` arrête les deux serveurs. Ce lancement utilise les ports locaux 5175 et 3005. Il lit uniquement `SIGN_SPEAK_API_KEY` dans le `.env` ignoré ; il ne démarre ni la base, ni l’authentification, ni les routes du réseau social. Aucun service supplémentaire ni paquet n’est à installer si les dépendances du projet sont déjà installées.

## Les étapes

1. Choisir English ou Français. Lire « Prototype expérimental » et les limites : **30 secondes et 10 Mo**, MP4 ou WebM. Ces limites du prototype sont plus petites que celles de l’API.
2. Choisir un fichier, ou autoriser la caméra et filmer. Aucun microphone n’est utilisé. La caméra s’arrête à 29 secondes pour garder une marge. L’aperçu reste sur l’appareil. Mettre en pause, ralentir ou agrandir ; « Recommencer » permet de choisir une autre vidéo.
3. Lire l’accord, non coché au départ. Sign-Speak recevra la vidéo, peut la garder et l’utiliser pour entraîner son IA. Seule l’ASL est reconnue ici ; le texte peut être faux. Obtenir l’accord des personnes filmées. Sans case cochée, aucun envoi n’est accepté.
4. Choisir « Envoyer pour obtenir une proposition en anglais ». Les états indiquent l’envoi local, l’envoi à Sign-Speak, l’analyse, puis « Prêt » ou un échec. Les appels utilisent les crédits déjà liés à la clé ; aucun achat automatique. L’envoi de quelques Mo peut prendre près d’une minute.
5. Relire la vidéo à côté des passages. Leur bouton de temps lance la lecture au début donné par l’API. Corriger le texte anglais, fusionner avec le passage suivant ou supprimer un passage. « Lire la proposition originale de la machine » montre la version séparée, intacte.
6. Enregistrer les corrections, puis choisir **« J’approuve ce texte »**. Ce geste valide le texte, sans publier l’histoire. Après une correction, il faut enregistrer et approuver de nouveau. Un texte vide ne peut pas être approuvé.
7. Pour retirer le brouillon, choisir « Supprimer le brouillon et la vidéo locale », puis confirmer. La vidéo et le texte locaux sont supprimés. Le serveur annule un traitement connu en cours et demande la suppression du fichier téléversé chez Sign-Speak. Le résultat de cette demande est affiché ; elle peut être réessayée si elle échoue.

L’avatar synthétique de l’essai initial est disponible localement, si le dossier temporaire a été conservé : `_tmp/iris5/2026-12-28T08-30-13-186Z-3b3ab7ba/avatar.mp4`. C’est le seul média utilisé pour l’essai réel réalisé par l’agent. Chaque essai manuel suivant peut consommer les crédits existants de la clé.

## Confidentialité, reprise et limites

Les données locales sont dans `data/iris5/` et `uploads/iris5/`, ignorés par Git. L’accès réutilise le secret de propriétaire du navigateur, vérifié côté serveur par son empreinte. Il ne s’agit pas d’une nouvelle connexion de compte. Un autre navigateur ne peut pas consulter le brouillon ou sa vidéo ; partager le même profil de navigateur partage aussi cet accès. Effacer son stockage local peut faire perdre l’accès. La page et son API n’acceptent que des connexions locales.

Un rechargement propose les brouillons de ce navigateur. S’il faut reprendre une analyse après un arrêt du serveur, rouvrir le brouillon, relire/cocher l’accord puis choisir « Réessayer ou reprendre l’analyse ». Une demande de reconnaissance incertaine réutilise sa clé d’idempotence ; un travail connu en cours est seulement consulté, sans seconde création. Un échec définitif peut faire l’objet d’un nouvel essai explicite. Limite persistante : **trois créations de reconnaissance par jour UTC pour toute cette installation**, et dix brouillons locaux. La suppression d’un brouillon ne remet pas le budget à zéro.

La suppression distante n’est pas une garantie d’effacement immédiat : Sign-Speak annonce jusqu’à 14 jours de conservation résiduelle du fichier et 30 jours pour les résultats. Elle n’annule pas un entraînement déjà effectué. Si un téléversement a perdu sa réponse avant de fournir son identifiant, sa copie ne peut pas être identifiée pour suppression ; ce cas est indiqué explicitement. Le serveur conserve alors une petite trace de suppression sans texte ni vidéo pour permettre une nouvelle demande sur les fichiers connus.

La vérification locale inspecte le conteneur, la piste vidéo et les horodatages ; elle ne décode pas tous les codecs. Sign-Speak vérifie aussi le type et la durée du fichier avant la reconnaissance. Un fichier illisible, une durée invérifiable ou des passages sans temps utilisables donnent un échec explicite. Aucune transcription n’est inventée. La caméra a besoin d’un navigateur compatible avec `getUserMedia` et `MediaRecorder`.

## Contrôles sans API réelle

```powershell
$env:STORY_SKIP_DOTENV='1'
node --test test/iris5-signed-stories.test.js
node scripts/iris5-browser.mjs
```

Le second contrôle utilise des réponses synthétiques marquées comme telles et la caméra synthétique de Chrome. Il ne prouve aucune précision linguistique. Le script requiert le build et Chrome déjà installé. L’option `--real-avatar` est réservée à l’unique essai réel de cette étape ; un témoin persistant empêche de le relancer accidentellement. Ne pas supprimer ce témoin pour contourner cette limite.

## Site d’essai (jury)

```powershell
npm run build
$env:PORT='10000'; node scripts/iris5-demo.mjs
```

Ouvrir `http://127.0.0.1:10000/`. Sans `SIGN_SPEAK_API_KEY` dans l’environnement, l’exemple et le partage « vidéo seule » marchent, l’analyse est annoncée comme désactivée. Ce serveur accepte les visiteurs du réseau ; ses données (`data/iris5-demo/`, ignoré) sont effacées à chaque démarrage. Réglages en ligne : [EN-LIGNE.md](EN-LIGNE.md). Contrôles hors ligne : `node --test test/iris5-demo.test.js` et `node scripts/iris5-demo-browser.mjs`.
