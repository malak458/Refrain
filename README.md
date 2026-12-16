# Refrain

**Refrain** 
Refrain est une application web éducative destinée aux enfants qui souhaitent améliorer leur anglais tout en s'amusant.


L'idée est simple : apprendre l'anglais à travers les chansons que l'on aime ! Les enfants peuvent découvrir de nouveaux mots, comprendre leur signification, apprendre leur prononciation et enrichir progressivement leur vocabulaire grâce à la musique.

Avec une interface simple et interactive, Refrain transforme l'apprentissage de l'anglais en une expérience ludique, motivante et accessible.
Refrain encourage les enfants à pratiquer et à améliorer leur anglais à leur propre rythme, sans avoir l'impression de suivre un cours traditionnel.

L'application leur permet de :

Découvrir du nouveau vocabulaire à travers leurs chansons préférées.

Comprendre le sens des mots et des expressions en anglais.

Améliorer leur prononciation en écoutant les mots.

Développer leur capacité de mémorisation grâce à la répétition.

Réviser les mots appris de manière autonome et amusante.

![Page d'accueil de Refrain](screenshots/home/home.png.png)

## Fonctionnalités

- Recherche automatique d'une chanson via l'API Deezer
- Affichage de la pochette, de la photo de l'artiste et d'un extrait audio de 30 secondes
- Ajout, consultation et suppression de chansons
- Création d'un carnet de mots associé à chaque chanson
- Signification, transcription phonétique et prononciation en anglais
- Prononciation audio via le Free Dictionary API avec voix du navigateur en secours
- Mode révision masquant les significations
- Lecteur audio permanent lors de la navigation
- Stockage entièrement local avec SQLite
- Interface responsive avec animations et prise en charge du mouvement réduit

## Aperçu du fonctionnement

1. Entrez le titre d'une chanson et, éventuellement, son artiste.
2. Refrain cherche les informations disponibles sur Deezer.
3. Ajoutez les mots anglais inconnus avec leur signification.
4. Ouvrez une chanson pour retrouver son carnet de mots.
5. Écoutez les extraits, les mots et utilisez le mode révision.

## Technologies utilisées

- **.NET 8** — serveur web et API HTTP
- **ASP.NET Core Minimal API**
- **C#**
- **SQLite** avec `Microsoft.Data.Sqlite`
- **HTML, CSS et JavaScript** — interface monopage
- **API Deezer** — recherche de chansons, pochettes, photos et extraits
- **Free Dictionary API** — phonétique et prononciation
- **PlantUML** — diagrammes d'architecture

## Prérequis

- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)
- Une connexion Internet pour les recherches Deezer et les prononciations distantes

## Installation

Depuis GitHub :

```bash
git clone https://github.com/Zeinabmansour124/KITAB.git
cd KITAB/refrain
dotnet restore
```

## Lancement

```bash
dotnet run
```

Ouvrez ensuite l'adresse indiquée dans le terminal, généralement :

```text
http://localhost:5000
```

Le port exact peut varier selon la configuration de votre environnement.

## Compilation

```bash
dotnet build
```

Pour créer une version exécutable :

```bash
dotnet publish -c Release
```

## Structure du projet

```text
refrain/
├── Program.cs                   # API HTTP, SQLite et appels aux API externes
├── Refrain.csproj               # Projet ASP.NET Core .NET 8
├── refrain.db                   # Base SQLite locale, créée automatiquement
├── wwwroot/
│   ├── index.html               # Structure de l'application
│   ├── app.js                   # Routes, données et interactions
│   ├── fx.js                    # Effets visuels et notifications
│   ├── spa.js                   # Navigation monopage
│   └── style.css                # Mise en page et animations
├── diagramme_composants.puml    # Diagramme PlantUML
└── README.md
```

## Base de données

Au premier lancement, l'application crée automatiquement un fichier `refrain.db` à la racine du dossier du projet.

### Table `songs`

| Colonne | Description |
|---|---|
| `id` | Identifiant unique |
| `title` | Titre de la chanson |
| `artist` | Nom de l'artiste |
| `cover` | URL de la pochette |
| `artistImage` | URL de la photo de l'artiste |
| `preview` | URL de l'extrait audio |

### Table `words`

| Colonne | Description |
|---|---|
| `id` | Identifiant unique |
| `songId` | Chanson associée |
| `word` | Mot en anglais |
| `meaning` | Signification |
| `phonetic` | Transcription phonétique |
| `audio` | URL audio de prononciation |

## API disponible

| Méthode | Route | Description |
|---|---|---|
| `GET` | `/api/songs` | Liste les chansons |
| `POST` | `/api/songs` | Ajoute une chanson |
| `DELETE` | `/api/songs/{id}` | Supprime une chanson et ses mots |
| `GET` | `/api/words?songId={id}&limit={n}` | Liste les mots |
| `POST` | `/api/words` | Ajoute un mot |
| `GET` | `/api/words/{id}/pronunciation` | Récupère la prononciation d'un mot |
| `DELETE` | `/api/words/{id}` | Supprime un mot |
| `GET` | `/api/lookup?q={recherche}` | Recherche une chanson sur Deezer |

## Architecture

L'application utilise une architecture légère :

```text
Navigateur
   |
   | HTTP / API REST
   v
ASP.NET Core
   |                  |
   | SQLite          | HTTPS
   v                  v
refrain.db         Deezer / Free Dictionary
```

Le diagramme détaillé des composants est disponible dans [diagramme_composants.puml](diagramme_composants.puml).

## Confidentialité et fonctionnement hors ligne

- Les chansons et les mots sont enregistrés localement dans `refrain.db`.
- Aucun compte utilisateur ni serveur cloud n'est requis.
- La recherche Deezer nécessite Internet.
- Si la recherche Deezer échoue ou si la chanson est introuvable, l'application peut toujours enregistrer une chanson sans image ni extrait.
- Si Free Dictionary ne fournit pas de prononciation, le navigateur peut lire le mot avec sa synthèse vocale.

## Auteur

Projet réalisé dans le cadre d'une application de gestion d'apprentissage de l'anglais avec des chansons.
