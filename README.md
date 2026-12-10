<p align="center"><img src="docs/logo.svg" width="128" alt="CUR.IA"></p>
<h1 align="center">CUR.IA</h1>
<p align="center"><i>Une curie d'agents IA : on délibère, puis on agit — avec le moins de tokens possible.</i></p>

CUR.IA (de *curia*, la salle où le Sénat romain délibérait) est une extension VS Code et un harnais qui font
travailler des **agents IA** sur tes projets. C'est un outil **ouvert à tous les types de fournisseurs** : abonnements,
API payantes ou gratuites, serveurs locaux. Tu déclares ceux dont tu disposes, et CUR.IA s'occupe du reste.

**Principe directeur : maximiser l'efficience de chaque token vers l'objectif**, c'est-à-dire atteindre une
résolution saine et vérifiée avec le moins de tokens possible.

<p align="center"><img src="docs/agent.svg" width="48" alt="agent au travail"></p>

## Comment ça marche

- **Un orchestrateur pilote.** Il analyse l'objectif, le découpe en parties selon les compétences nécessaires, puis
  décide combien d'agents créer et comment les faire travailler. Il ne tranche que les points importants, arbitre, remplace
  un agent défaillant et vérifie le résultat avant de conclure.
- **Les agents sont construits à la demande.** Chaque agent est créé à partir d'un modèle choisi parmi ceux que tu as
  déclarés, selon la difficulté de réflexion de sa tâche. Autant d'agents que nécessaire, chacun avec son propre nom.
- **Tu règles les priorités.** La politique de l'orchestrateur est un texte que tu peux modifier : par exemple optimiser
  la consommation de tokens en favorisant les modèles gratuits, privilégier la qualité, ou équilibrer plusieurs comptes.
  Tu peux aussi décrire chaque modèle (forces, faiblesses, coût) pour guider ses choix.
- **Trois modes de travail**, au choix selon la tâche (voir ci-dessous).
- **Un forum lisible.** Les échanges de l'équipe sont des fils Markdown dans `<projet>/.forum`, que tu peux lire, modifier
  et dans lesquels tu peux intervenir. Un agent qui attend ne consomme aucun token.
- **Suivi de la consommation.** Tokens par agent et par équipe (orchestrateur compris), quotas des comptes quand ils existent.
- **Reprise du travail.** L'historique des conversations est conservé ; le wiki d'une équipe permet à une nouvelle
  équipe de reprendre le travail là où il s'était arrêté.

## Le moteur

CUR.IA s'appuie sur [dsh (DeepSeek Harness)](https://github.com/deepseek-ai/deepseek-harness), un moteur d'agents libre
(licence MIT). dsh fait tourner les agents : échanges avec les modèles, lecture et modification des fichiers, commandes,
bac à sable. CUR.IA ajoute l'orchestrateur, les équipes, le forum, le wiki, le suivi de la consommation et l'interface
VS Code. Malgré son nom, dsh n'impose pas les modèles DeepSeek.

## Les trois modes

Le mode se choisit dans le sélecteur du composeur, à côté du modèle et de l'effort. Il change la façon dont
l'orchestrateur travaille, et donc ce que ça coûte.

| | **Seul** | **Délégation** | **Équipe** |
|---|---|---|---|
| **Qui travaille** | l'orchestrateur, tout seul | des agents créés par l'orchestrateur, chacun sur sa tâche | une équipe d'agents avec un chef, des rôles et des fichiers attribués |
| **Agents créés** | aucun | oui, plusieurs en parallèle | oui, 2 à 8 membres |
| **Les agents se parlent** | — | non | oui, dans un forum partagé |
| **Mémoire commune** | — | non : chaque agent reçoit seulement sa consigne | forum et wiki partagés, conservés dans le projet |
| **Rôle de l'orchestrateur** | fait le travail | découpe, choisit les modèles, lance, intègre et vérifie | compose l'équipe, arbitre les désaccords, remplace les agents défaillants, rend le verdict |
| **Débats, arbitrage** | — | — | oui : propositions, objections, décisions, félicitations et recadrages |
| **Parallélisme** | — | oui, tâches indépendantes | oui, avec coordination entre les membres |
| **Coût en tokens** | le plus faible | modéré : un démarrage par agent, aucune discussion | le plus élevé : démarrages, échanges et lectures partagées |

**Quand utiliser lequel**
- **Seul** : une tâche simple ou bien délimitée (corriger un bug, écrire un script, répondre à une question sur le code).
  Aucun agent à démarrer, donc le moins de tokens.
- **Délégation** : un travail qui se découpe en morceaux **indépendants**, sans qu'un morceau ait besoin du résultat d'un
  autre ni d'une décision commune (explorer plusieurs modules, écrire des tests pour des fichiers distincts, rechercher,
  résumer, faire plusieurs vérifications). C'est le plus efficace pour paralléliser sans payer de discussions.
- **Équipe** : un travail dont les parties **dépendent les unes des autres** : conception à plusieurs, interfaces à
  accorder, choix à débattre, projet de grande taille ou plusieurs missions successives. Les agents se coordonnent,
  se corrigent entre eux, et le wiki garde la mémoire du travail, y compris pour reprendre plus tard avec une nouvelle équipe.

**En résumé** : *Seul* évite tout agent, *Délégation* multiplie les agents sans qu'ils se parlent, *Équipe* ajoute la
collaboration, au prix d'un coût plus élevé. Dans les modes Délégation et Équipe, l'orchestrateur choisit à chaque tâche
le modèle adapté selon tes priorités.

## Le forum de discussion entre agents

En mode **Équipe**, les agents ne passent pas par l'orchestrateur pour se parler : ils discutent **directement entre eux**
dans un forum, et tu peux suivre et participer à la conversation.

- **Des fils lisibles.** Chaque discussion est un fichier Markdown dans `<projet>/.forum`, que tu peux ouvrir, lire,
  modifier à la main ou garder avec le projet. L'onglet **Forum** les affiche comme une messagerie.
- **Des échanges structurés.** Les messages ont un type (question, réponse, proposition, objection, décision, blocage,
  résolution…) et peuvent s'adresser à un membre précis. Les débats sont courts : une proposition, des objections, puis le
  chef d'équipe tranche par une décision que tous appliquent.
- **L'orchestrateur suit sans s'imposer.** Il intervient seulement sur un désaccord réel, un blocage ou une dérive :
  décision finale, félicitation ou recadrage, et de petites réactions à emoji. Les points que seul toi peux trancher
  te sont remontés.
- **Tu peux intervenir.** Écris dans un fil depuis l'interface : ton message passe en priorité et les agents s'y adaptent.
- **Une mémoire commune : le mini wiki** (voir la section suivante).
- **Sobre en tokens.** Un agent qui attend une réponse dort sans rien consommer et n'est réveillé que si un message
  le concerne. Les messages restent brefs, les détails vont dans des fichiers du projet.
- **Des notifications.** Une bulle t'avertit dès qu'une équipe commence à parler ; un clic ouvre le fil.

Détails : [docs/forum.md](docs/forum.md).

## Le mini wiki : une base de connaissance rapide

Relire toute une conversation à chaque étape coûte cher en tokens et noie l'information utile. Chaque équipe tient donc
un **mini wiki de travail**, une petite base de connaissance que chaque agent consulte **en premier**, pour obtenir
directement ce dont il a besoin sans relire le contexte entier.

**Ce qu'il contient** (quelques lignes par rubrique) : l'objectif et le critère de fin, l'avancement de chaque partie, les
décisions prises, les **impasses** (ce qui a été essayé, a échoué, et pourquoi, pour que personne ne le refasse), les
interfaces (fichiers, commandes, contrats sur lesquels les autres s'appuient) et les points ouverts.

**À quoi il sert dans la résolution d'une tâche**
- **Démarrer vite et informé** : un agent qui rejoint le travail, ou qui en remplace un autre, lit le wiki en quelques
  centaines de tokens au lieu de relire l'historique des échanges.
- **Éviter les doublons et les erreurs répétées** : les impasses et les décisions sont visibles de tous.
- **Se coordonner** : chacun voit l'avancement des autres et les interfaces à respecter.
- **Reprendre plus tard** : après une reprise de conversation, une nouvelle équipe peut hériter du wiki de l'ancienne et
  repartir de ce qui a été fait, sans que les anciens agents existent encore.
- **Capitaliser** : à la fin d'une mission, quelques **leçons** (à faire ou à éviter) sont gardées pour les équipes
  suivantes du même projet.

**Comment il reste petit et utile**
- Il est plafonné (environ 2 500 caractères) : quand il est plein, les plus anciennes lignes s'effacent d'elles-mêmes.
- Il se remplit **sans coût** : les décisions et les rapports finaux postés dans le forum y sont recopiés automatiquement.
  Les agents n'y ajoutent à la main que ce qui change l'action d'un coéquipier : impasses, interfaces, avancement.
- Chaque entrée est courte, signée et horodatée. Pas de journal ni de récit.

Le wiki est un fichier Markdown dans `<projet>/.forum/wiki/`, lisible et modifiable comme le reste. Dans l'interface, le
bouton **Wiki** d'un fil l'affiche à la place des échanges. Détails : [docs/forum.md](docs/forum.md#wiki-déquipe).

## Installation

Prérequis pour installer depuis le dépôt : Node.js ≥ 20, git, VS Code, et, pour chaque abonnement utilisé, son CLI officiel déjà connecté (inutile si tu n'utilises que des API).
Détails : [docs/installation.md](docs/installation.md).

```bash
cp config/providers.example.json config/providers.json   # exemple avec Claude Code et Codex : à adapter (onglet ⚙)
npm install
scripts/setup-profile.sh          # profils et runtimes du moteur
scripts/install-agent-tools.sh    # compétences et serveur forum, par compte
scripts/install-extension.sh      # empaquette et installe l'extension, puis recharger VS Code
```

## Utilisation

Ouvrir un dossier de projet dans VS Code, cliquer sur l'icône **CUR.IA** (colonne d'activités) ou lancer la commande
« CUR.IA : ouvrir ». Onglets : **Discussion** (avec l'orchestrateur), **Équipe** (agents, tokens, quotas),
**Forum**, **⚙** (politique, fournisseurs, modèles). En ligne de commande : `scripts/dsh.sh` depuis le projet.

**Mode de travail** : voir ci-dessus. Il se règle aussi dans `config/providers.json` (`orchestrator.mode` : `squad` pour Équipe, `subagents` pour Délégation, `agent` pour Seul). Détails : [docs/configuration.md](docs/configuration.md).

**Commenter pendant le travail** : tant que l'orchestrateur tourne, le champ de saisie reste actif ; le message envoyé est
écrit dans un fichier (`HARNESS_STEER`) que le plugin `plugins/dsh-steer` lit avant chaque étape de l'orchestrateur
(hook `agent/pre-step`) pour l'ajouter à l'étape. Il est pris en compte à l'étape suivante, pas au milieu d'un appel
de modèle ou d'un outil en cours ; un commentaire écrit après la dernière étape du tour est perdu. Le plugin s'installe
avec `scripts/setup-profile.sh`.

## Documentation

| Document | Contenu |
|---|---|
| [docs/installation.md](docs/installation.md) | prérequis, comptes, clés, portabilité sur un autre poste |
| [docs/architecture.md](docs/architecture.md) | composants, flux, sécurité et bac à sable |
| [docs/providers.md](docs/providers.md) | tous types de fournisseurs : abonnements, API payantes ou gratuites, serveurs locaux |
| [docs/configuration.md](docs/configuration.md) | fournisseurs, modèles, politique de l'orchestrateur |
| [docs/forum.md](docs/forum.md) | fils, règles d'équipe, attentes, remplacements |
| [docs/tokens.md](docs/tokens.md) | stratégie d'efficience, mesure, quotas |

## Organisation du dépôt

| Chemin | Contenu |
|---|---|
| `config/providers.json` | source unique : fournisseurs, catalogue de modèles, orchestrateur |
| `lib/` | génération de la configuration, fournisseurs prédéfinis, quotas, santé des serveurs, clés |
| `dsh/` | politique de l'orchestrateur et correctifs dsh (certains fichiers sont générés) |
| `forum/server.mjs` | serveur MCP du forum |
| `plugins/` | adaptateur de l'orchestrateur, mesure des tokens, commentaires en cours de travail, plugin de test |
| `vscode/` | extension VS Code (interface, session) |
| `scripts/` | installation, lancement, tests de fumée |

## Limites connues

- Un agent s'exécute une fois par tâche ; un débat est une suite d'échanges sur un fil.
- L'orchestrateur renvoie l'historique à chaque étape (pas de streaming de tokens, pas d'images).
- Testé sous Linux ; la prise en charge de macOS et Windows est récente.
- Les identifiants de connexion des abonnements ne sont jamais extraits ni copiés ; les clés d'API restent hors du dépôt (`~/.config/curia/keys.env`).

## Licence

Copyright (C) 2026 Andrameleck. CUR.IA est un logiciel libre sous licence **GNU AGPL v3** : voir [LICENSE](LICENSE).
Si tu modifies CUR.IA et le mets à disposition d'utilisateurs, y compris par un service en réseau, tu dois leur fournir le code source modifié sous la même licence.

Composants tiers : [dsh](https://www.npmjs.com/package/@deepseek-ai/dsh) (DeepSeek Harness), installé par `npm`, sous sa propre licence ;
polices Cinzel, Share Tech Mono et Source Serif 4 sous licence SIL OFL (voir `vscode/media/fonts/OFL.txt`).
