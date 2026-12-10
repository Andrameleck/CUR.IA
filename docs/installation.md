# Installation

## Prérequis

| Élément | Remarque |
|---|---|
| Node.js ≥ 20, npm | Linux testé ; macOS et Windows pris en charge. Le bac à sable est celui de dsh (Landlock, Seatbelt, ACL Windows) |
| VS Code ≥ 1.85 et la commande `code` | pour l'extension |
| Client Claude Code et/ou Codex | seulement pour les abonnements ; [Claude Code](https://code.claude.com/docs/en/setup) (`npm install -g @anthropic-ai/claude-code`), [Codex](https://github.com/openai/codex) (`npm install -g @openai/codex`). Un compte dont le client manque est ignoré, avec un message |
| Clés d'API (facultatif) | pour les fournisseurs API, dans `~/.config/curia/keys.env` |
| git et accès réseau | `install-agent-tools.sh` clone des dépôts |
| python3 | seulement pour les tests de fumée |

L'ancien fichier `~/.config/agent-harness/keys.env` est toujours lu s'il n'existe pas de nouveau fichier.

## Étapes

```bash
cp config/providers.example.json config/providers.json
                                 # exemple avec Claude Code et Codex ; ajoutez vos API et serveurs locaux
                                 # depuis l'onglet ⚙ (le vrai fichier n'est pas dans le dépôt)
npm install
scripts/setup-profile.sh         # profils dsh + runtimes (claude-code, codex)
scripts/install-agent-tools.sh   # skills + serveur forum sur chaque compte, tool_timeout 600 s
scripts/install-extension.sh     # empaquette vscode/ en curia.vsix et l'installe
```

Puis recharger la fenêtre VS Code. Le réglage `curia.root` (ou `vscode/root.txt`, écrit par le script)
indique où se trouve le dépôt.

## Comptes

Chaque compte Claude est un dossier de configuration (`~/.claude-<nom>`) ; Codex utilise `~/.codex` ou
`~/.codex-<nom>`. Déclarez-les dans `config/providers.json` (voir [configuration](configuration.md)) ou via l'onglet ⚙.
CUR.IA ne lit jamais les jetons OAuth : il lance les CLI officiels.

## Sur un autre poste

L'extension seule ne suffit pas : elle lance le dépôt (`scripts/dsh.sh`). Sur un autre PC, cloner le dépôt,
refaire les trois scripts ci-dessus, se connecter aux CLI, recréer `keys.env`, puis régler `curia.root`.

## Mise à jour depuis « Agent Harness »

`install-extension.sh` désinstalle l'ancienne extension `local.agent-harness`. Les identifiants internes sont
devenus `curia` : le réglage `agentHarness.root` devient `curia.root`.

## Tests de fumée

`scripts/smoke-test.sh [agent_tool ...]` (ou `npm run smoke`) : bout-en-bout, le tour principal est joué par le
modèle scripté (`plugins/dsh-llm-script`, aucun LLM pour l'orchestrateur) et chaque agent appelé doit répondre
`<NOM>-OK`. Attention : les agents, eux, tournent sur leur CLI réel — donc un peu de quota. Par défaut les six
agents payants, dont opus et astra : cibler, par exemple `scripts/smoke-test.sh agent_codex_luna agent_claude_haiku`.
Nécessite `python3`, le profil `agents-cli` (posé par `setup-profile.sh`), `git` et le réseau.

## Paquet pour le Marketplace

`scripts/package-marketplace.sh` fabrique `dist/curia-<version>.vsix`, qui contient le moteur : pas de dépôt à
cloner, ni git ni Node.js à installer. Au premier lancement, l'extension le copie dans son dossier de données
et installe les dépendances toute seule (en téléchargeant Node.js s'il manque). Une nouvelle version de l'extension (champ `version` de `vscode/package.json`) propose la
mise à jour ; la configuration est conservée. Si `curia.root` est renseigné, le dépôt indiqué est utilisé.

Avant de publier : créer un éditeur sur <https://marketplace.visualstudio.com/manage>, mettre son identifiant
dans `publisher` (`vscode/package.json`), puis refaire le paquet et l'envoyer depuis cette page.
