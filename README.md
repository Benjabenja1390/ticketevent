# EventTickets — Billetterie locale

Application complète de billetterie d'événements, 100% fonctionnelle en local.
Aucune clé API externe, aucun vrai paiement, aucun vrai envoi d'email.

## Stack technique

- **Node.js + Express** (serveur et routage)
- **SQLite** via `better-sqlite3` (fichier unique `db/tickets.db`, aucune installation externe)
- **EJS** pour les templates HTML côté serveur
- **qrcode** pour générer les QR codes des billets
- **html5-qrcode** (chargé via CDN) pour scanner les QR codes avec la webcam, côté navigateur
- CSS vanilla (aucun framework front lourd)

## Installation et lancement

```bash
npm install
npm start
```

Puis ouvrez votre navigateur à l'adresse :

**http://localhost:3000**

## Accès admin

URL : **http://localhost:3000/admin**

Mot de passe par défaut : **`admin1234`**
(modifiable dans le fichier `.env`, variable `ADMIN_PASSWORD`)

> Autorisez l'accès à la caméra dans votre navigateur pour utiliser le scanner de QR code.
> Si la caméra n'est pas disponible, un champ de saisie manuelle de l'ID du billet est fourni.

## Fonctionnement

### Site public
1. Page d'accueil : liste des événements fictifs
2. Sélection du nombre de billets
3. Formulaire de paiement fictif (validation de format basique + faux délai de traitement)
4. Génération automatique d'un billet par ticket acheté, avec QR code unique et signé (HMAC)
5. Page de confirmation : affichage des billets, impression/téléchargement PDF via le bouton d'impression du navigateur, simulation d'envoi d'email

### Base de données (`db/tickets.db`, créée automatiquement au premier lancement)
Chaque billet possède : identifiant unique (UUID), événement associé, nom de l'acheteur, statut
(`valide` / `déjà_entré` / `refusé`), date d'achat, date d'entrée si scanné.

### Interface admin (`/admin`)
- Scanner de QR code via webcam (ou saisie manuelle)
- Résultat visuel immédiat :
  - ✅ Vert : billet valide → marqué automatiquement comme "déjà entré"
  - ⚠️ Orange : billet déjà utilisé (affiche la date/heure du premier scan)
  - ❌ Rouge : billet invalide, inconnu, ou signature falsifiée
- Compteur d'entrées en temps réel (rafraîchi toutes les 5 secondes)
- Tableau complet de tous les billets et de leur statut

## Structure du projet

```
EventTickets/
├── server.js              # Serveur Express principal (toutes les routes)
├── db/
│   ├── database.js        # Connexion SQLite + schéma + données de démo
│   └── tickets.db          # Fichier de base de données (généré au 1er lancement)
├── views/                  # Templates EJS
│   ├── index.ejs
│   ├── event.ejs
│   ├── checkout.ejs
│   ├── confirmation.ejs
│   ├── ticket-single.ejs
│   ├── admin-login.ejs
│   └── admin.ejs
├── public/
│   ├── css/style.css
│   ├── js/checkout.js      # Validation formulaire + spinner de paiement fictif
│   ├── js/scanner.js       # Scan QR webcam + saisie manuelle + compteur live
│   └── images/*.svg        # Images placeholder des événements
├── .env                    # ADMIN_PASSWORD, SESSION_SECRET, PORT
└── package.json
```

## Notes de sécurité (démonstration uniquement)

- Chaque QR code encode `{ id, token }` où `token` est un HMAC-SHA256 signé côté serveur
  avec `SESSION_SECRET`. Toute tentative de modifier l'ID ou de forger un token sans
  connaître le secret est détectée et rejetée comme "billet invalide".
- Ce projet est une démonstration : le mot de passe admin est simple et stocké en clair
  dans `.env`. Ne pas utiliser tel quel en production.

## Réinitialiser les données

Pour repartir de zéro, supprimez simplement le fichier de base de données puis relancez le serveur :

```bash
rm db/tickets.db db/tickets.db-wal db/tickets.db-shm
npm start
```

Les événements de démonstration seront automatiquement recréés.
