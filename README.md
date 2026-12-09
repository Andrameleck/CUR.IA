<p align="center"><img src="docs/logo.svg" width="128" alt="CUR.IA"></p>
<h1 align="center">CUR.IA</h1>
<p align="center"><i>Une curie d'agents IA : on délibère, puis on agit — avec le moins de tokens possible.</i></p>

CUR.IA (de *curia*, la salle où le Sénat romain délibérait) est une extension VS Code et un harnais qui
orchestrent des **équipes d'agents IA de fournisseurs différents** (abonnements Claude et Codex, modèles
gratuits sur serveurs OpenAI-compatibles). Les agents débattent dans un **forum en Markdown lisible**,
sous la direction d'un orchestrateur qui ne décide que des points importants.

**Principe directeur : maximiser l'efficience de chaque token vers l'objectif.** Atteindre une
résolution saine et vérifiée avec le moins de tokens possible, en gardant équipes, hiérarchie et forum.

<p align="center"><img src="docs/agent.svg" width="48" alt="agent au travail"></p>

## Ce que ça fait

- **Orchestrateur** (Claude ou Codex, au choix) : découpe l'objectif en parties et compétences, compose l'équipe, arbitre, remplace les agents défaillants, rend le verdict.
- **Agents construits à partir de modèles** : autant d'agents que nécessaire par modèle, nommés d'après leur modèle (`sol`, `luna_1`, `luna_2`, `qwen-flash`…). Les équipes reçoivent un nom aléatoire tiré de la pop culture des années 80-90.
- **Gratuit d'abord** : les modèles gratuits (Strata, Argo) reçoivent tout ce qui ne demande pas un modèle frontière ; sinon un modèle payant léger (luna, haiku). Opus et Astra ne sont appelés qu'en expert, à la demande.
- **Forum** : fils de discussion Markdown dans `<projet>/.forum`, lisibles et modifiables à la main ; l'humain peut intervenir. Attentes par événements : un agent qui attend ne consomme aucun token.
- **Quotas et tokens** : jauges 5 h / semaine par compte, tokens consommés par agent et par équipe (orchestrateur compris).
- **Retour de l'orchestrateur** : félicitation ou recadrage uniquement lors d'une divergence réelle.

## Installation

Prérequis : Linux, Node.js ≥ 20, VS Code, et les CLI officiels `claude` / `codex` déjà connectés pour chaque compte utilisé.
Détails : [docs/installation.md](docs/installation.md).

```bash
cp config/providers.example.json config/providers.json   # fournisseurs et serveurs : à adapter au poste
npm install
scripts/setup-profile.sh          # profils et runtimes dsh
scripts/install-agent-tools.sh    # skills + serveur forum, par compte
scripts/install-extension.sh      # empaquette et installe l'extension, puis recharger VS Code
```

## Utilisation

Ouvrir un dossier de projet dans VS Code, cliquer sur l'icône **CUR.IA** (colonne d'activités) ou lancer la commande
« CUR.IA : ouvrir ». Onglets : **Discussion** (avec l'orchestrateur), **Équipe** (agents, tokens, quotas),
**Forum**, **⚙** (politique, fournisseurs, modèles). En ligne de commande : `scripts/dsh.sh` depuis le projet.

**Mode de l'orchestrateur** (sélecteur à côté du modèle et de l'effort, `orchestrator.mode` dans `config/providers.json`) :
`squad` (défaut) délègue aux agents et au forum ; `agent` le fait travailler seul, avec ses seuls outils de fichiers et de
shell (ni outils `agent_*`, ni forum). Le choix est appliqué à la génération (`node lib/config.js`).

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
| [docs/configuration.md](docs/configuration.md) | fournisseurs, modèles, politique de l'orchestrateur |
| [docs/forum.md](docs/forum.md) | fils, règles d'équipe, attentes, remplacements |
| [docs/tokens.md](docs/tokens.md) | stratégie d'efficience, mesure, quotas |

## Organisation du dépôt

| Chemin | Contenu |
|---|---|
| `config/providers.json` | source unique : fournisseurs, catalogue de modèles, orchestrateur |
| `lib/` | génération de la configuration, quotas, santé des modèles, clés |
| `dsh/` | politique de l'orchestrateur et correctifs dsh (certains fichiers sont générés) |
| `forum/server.mjs` | serveur MCP du forum |
| `plugins/` | adaptateur CLI pour l'orchestrateur, mesure des tokens, plugin de test |
| `vscode/` | extension VS Code (interface, session) |
| `scripts/` | installation, lancement, tests de fumée |

## Limites connues

- Une délégation s'exécute une fois ; un débat est une suite de délégations sur un fil.
- L'orchestrateur renvoie l'historique à chaque étape (pas de streaming de tokens, pas d'images).
- Les identifiants OAuth ne sont jamais extraits ni copiés ; les clés d'API restent hors du dépôt (`~/.config/curia/keys.env`).

## Licence

Copyright (C) 2026 Andrameleck. CUR.IA est un logiciel libre sous licence **GNU AGPL v3** : voir [LICENSE](LICENSE).
Si tu modifies CUR.IA et le mets à disposition d'utilisateurs, y compris par un service en réseau, tu dois leur fournir le code source modifié sous la même licence.

Composants tiers : [dsh](https://www.npmjs.com/package/@deepseek-ai/dsh) (DeepSeek Harness), installé par `npm`, sous sa propre licence ;
polices Cinzel, Share Tech Mono et Source Serif 4 sous licence SIL OFL (voir `vscode/media/fonts/OFL.txt`).
