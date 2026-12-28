# IRIS 5 — histoires signées en ASL

Plan du 28 décembre 2026. Cible : démonstration locale terminée le **31 décembre à 18 h, heure d’Afrique du Sud (UTC+2)**. La préparation sans écran est terminée. La nouvelle étape autorisée construit le parcours auteur local : vidéo, accord, correction et approbation. Publication et parcours lecteur restent pour plus tard.

## Ce qui sera montré

Une personne raconte en ASL, corrige le texte anglais proposé et décide de publier. Le lecteur retrouve la vidéo originale, le texte approuvé et une traduction étiquetée automatique. Seule cette chaîne constitue la contribution IRIS 5 ; l’existant est décrit dans le [journal](JOURNAL.md).

## Parcours de la personne qui signe

1. Choisir une vidéo ASL ou filmer avec arrêt et aperçu. Expliquer le traitement par Sign-Speak et demander l’accord des personnes identifiables. Limite proposée : 30 secondes et 10 Mo ; vérifier durée, conteneur et contenu côté serveur.
2. Garder un brouillon privé et la vidéo originale. Une action explicite lance IRIS 5 ; afficher attente, échec ou texte reçu. Aucun changement de réglage ne publie un brouillon.
3. Montrer « Proposition automatique en anglais », avec la vidéo. L’auteur corrige ; confirmation obligatoire du texte et de la visibilité. Un résultat vide reste un échec.
4. Publier la version approuvée, conserver l’origine ASL et la validation. Toute correction invalide les traductions en cache. Respecter retrait, suppression et anonymat existants.

## Parcours du lecteur

Ouvrir une histoire autorisée, lire la vidéo avec commandes accessibles, sans lecture automatique. Lire l’anglais validé, puis demander sa traduction par le mécanisme existant fondé sur l’identifiant d’histoire. Garder la vidéo et l’étiquette automatique. Distinguer **langue signée originale : ASL** et **langue du texte : anglais**. Les droits de lecture s’appliquent à la vidéo ; média privé : `private, no-store`.

## Fichiers et données à prévoir

| Nouveaux fichiers proposés | Rôle |
| --- | --- |
| `server/iris5/sign-speak.js` | Adaptateur HTTP, téléversement, attente bornée, erreurs et quotas ; appelé par l’entrée AI commune. |
| `server/iris5/store.js`, `service.js`, `routes.js` | Vidéos et brouillons locaux, consentement, propriété et validation ; aucune dépendance Supabase en V1. |
| `src/iris5/SignedStoryCapture.jsx`, `SignedStoryReview.jsx`, `SignedStoryPlayer.jsx` | Capturer, relire, lire ; composants isolés, à une étape ultérieure. |
| `test/iris5-*.test.js` | Accès, limites, panne, validation obligatoire, conservation de l’original. |

Raccords futurs : `server/ai/index.js` pour les appels de modèles ; `server/index.js` pour les nouvelles routes avant le catch-all ; contrôleur et pages pour les composants ; traduction et empreinte pour la langue du texte et l’invalidation. Réutiliser les contrôles de propriété ; préserver authentification, routes actuelles et style. Consigner chaque raccord.

Stockage proposé : `data/iris5/` et `uploads/iris5/`, ignorés. Données liées à l’histoire : propriétaire vérifié, référence et SHA-256 vidéo, type/durée/taille vérifiés, ASL, consentement daté, modèle, état, proposition anglaise privée, texte corrigé, date/version approuvées. Masquer identifiants fournisseur et URL temporaires. États : reçu → traitement → à relire → approuvé ; échec distinct. Aucune migration en ligne.

## Risques et limites

L’[essai avatar](essais-api.md) ne mesure pas l’ASL d’une personne réelle : prévoir une évaluation volontaire, sans inventer de validation linguistique. ASL ne signifie ni LSF ni SASL. « Community member » masque un nom, pas un visage : l’expliquer. Ne promettre aucune suppression immédiate chez Sign-Speak.

Utiliser le téléversement validé, des limites et des erreurs récupérables. Après un délai dépassé, vérifier l’état avant relance : idempotence et état local durable. Toute route à crédits vérifiera histoire et propriétaire, refusera le texte libre et limitera les créations par personne. Aucun autre fournisseur, achat, hébergement supplémentaire ou déploiement prévu.

## Ordre de travail

- **28 décembre** : base, essai réel borné, preuves, plan et commit local — objet de cette étape.
- **29 décembre** : stockage vidéo local, adaptateur via `server/ai/index.js`, traitement et tests d’accès ; parcours complet par API locale avec données synthétiques.
- **30 décembre** : capture et relecture, confirmation obligatoire, lecteur vidéo et traduction du texte corrigé ; tests navigateur et consentement de démonstration.
- **31 décembre, avant 18 h UTC+2** : répéter la démo, vérifier secrets et limites, préparer une courte présentation distinguant ancien et nouveau. Si l’essai humain manque, annoncer « démontré avec avatar » ; ne pas prétendre une validation humaine. Garder la soirée comme marge.
