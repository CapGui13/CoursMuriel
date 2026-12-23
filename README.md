# CoursMuriel

Site de donnes de bridge pour les cours de Muriel.

Structure basée sur le projet QPJB, avec une configuration indépendante.

## Ajouter une séance

Créer un dossier de séance à la racine du dépôt, puis y ajouter les fichiers PBN et renseigner les liens de jeu dans `config.json`, comme auparavant. Le build GitHub Pages existant (Jekyll) génère automatiquement le catalogue et la version du cache, sans script supplémentaire ni requête API depuis le navigateur.

Après la première ouverture en ligne et l'installation complète du cache, les cours/PBN sont disponibles hors connexion. Un site jamais ouvert, un cache effacé ou le lecteur externe « Jouer » nécessitent une connexion. Le lecteur externe n’est ouvert qu’au clic.

## Recette locale

Le catalogue et le service worker contiennent des modèles Jekyll : servir le site généré et non les fichiers sources bruts. Avec la même version de Jekyll/GitHub Pages que le build existant, générer le site dans `_site` puis lancer `node --test tests/offline.test.mjs`. Un autre dossier peut être précisé via `COURSMURIEL_BUILD_DIR`. Le test compare les PBN et la configuration publiés aux fichiers source et simule le service worker sans réseau.
