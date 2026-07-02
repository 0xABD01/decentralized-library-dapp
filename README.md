# Bibliothèque Blockchain

Application web décentralisée (dApp) de gestion de bibliothèque construite sur Ethereum. Toutes les données — livres, utilisateurs, emprunts — sont stockées directement sur la blockchain via un smart contract Solidity. Aucune base de données, aucun backend.

## Stack

| Couche | Technologie |
|---|---|
| Smart contract | Solidity ^0.8.19 |
| Blockchain locale | Ganache (port 7545, Chain ID 1337) |
| Wallet | MetaMask |
| Frontend | HTML / CSS / JavaScript vanilla |
| Bibliothèque Web3 | ethers.js v5 |

## Fonctionnalités

- Connexion via MetaMask (bascule automatique sur le réseau Ganache)
- Inscription on-chain (username + email stockés dans le contrat)
- Catalogue de livres avec statut disponible / emprunté
- Emprunt et retour de livres (transactions blockchain)
- Système de rôles : **Owner** → **Admin** → **Utilisateur**
- Interface admin : ajout/suppression de livres, gestion des utilisateurs, statistiques

## Système de rôles

```
Owner (déployeur)
├── Nommer / révoquer des admins
└── Tous les droits admin

Admin
├── Ajouter / supprimer des livres
├── Voir tous les utilisateurs
└── Voir les statistiques

Utilisateur
├── Parcourir les livres
├── Emprunter un livre disponible
└── Retourner un livre emprunté
```

## Structure du projet

```
blockchain-library/
├── Library.sol      — Smart contract Solidity
├── deploy.js        — Script de déploiement (compile + déploie sur Ganache)
├── index.html       — Interface HTML (3 vues : connexion, inscription, dashboard)
├── style.css        — Styles
├── app.js           — Logique Web3 (connexion MetaMask, appels contrat, UI)
├── ethers.min.js    — ethers.js v5 (bundlé localement)
└── package.json     — Dépendances npm
```

## Installation & démarrage

### Prérequis

- [Node.js](https://nodejs.org) v16+
- [Ganache](https://trufflesuite.com/ganache/) lancé sur le port 7545
- [MetaMask](https://metamask.io) installé dans le navigateur

### Déployer le contrat

```bash
npm install
node deploy.js
```

Le script compile `Library.sol`, déploie le contrat sur Ganache et met à jour automatiquement l'adresse dans `app.js`.

### Lancer l'application

```bash
npx serve .
```

Puis ouvrir `http://localhost:3000` dans le navigateur.

### Configurer MetaMask

L'application ajoute automatiquement le réseau Ganache dans MetaMask lors de la première connexion. Il suffit d'approuver la demande.

Pour utiliser le compte Owner, importer la clé privée du compte #0 de Ganache dans MetaMask.

## Smart contract — fonctions principales

| Fonction | Accès | Description |
|---|---|---|
| `register(username, email)` | Public | Créer un compte on-chain |
| `getBooks()` | Public | Lister tous les livres |
| `borrowBook(id)` | Inscrit | Emprunter un livre |
| `returnBook(id)` | Inscrit | Retourner un livre |
| `addBook(title, author, genre)` | Admin | Ajouter un livre |
| `removeBook(id)` | Admin | Supprimer un livre |
| `getAllUsers()` | Admin | Lister tous les utilisateurs |
| `grantAdmin(address)` | Owner | Donner les droits admin |
| `revokeAdmin(address)` | Owner | Retirer les droits admin |
| `getStats()` | Public | Statistiques globales |
