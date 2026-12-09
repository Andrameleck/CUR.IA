# Configuration

Tout passe par `config/providers.json` (éditable depuis l'onglet ⚙) puis `node lib/config.js` (lancé par `scripts/dsh.sh`).

## Fournisseurs

| Type | Champs | Exemple |
|---|---|---|
| `claude` | `configDir` | `~/.claude-claude-sonnet` |
| `codex` | `configDir` | `~/.codex` |
| `openai` | `baseURL`, `apiKeyEnv` | Argo, serveur Strata local |

## Modèles

Chaque fiche : `id`, `provider`, `model`, `cost` (`free` / `low` / `medium` / `high`), `short` (préfixe du nom d'agent),
`strengths`, `weaknesses`, `tasks`, `parallel`, `contextWindow`. L'orchestrateur lit ces fiches pour choisir ;
les modèles `free` passent en premier, `high` (opus, astra) seulement en expert.

## Orchestrateur

`orchestrator.agent` et `orchestrator.effort` (`low` / `medium` / `high`). Sa politique, `dsh/orchestrator.md`,
est modifiable dans l'onglet ⚙ ; `dsh/orchestrator.default.md` est la version par défaut.

`orchestrator.mode` vaut `squad` par défaut (agents et forum) ou `agent` (travail seul,
sans outils de délégation ni forum). Le sélecteur de la discussion applique ce choix à la génération.

## Commenter pendant le travail

Le champ de discussion reste actif pendant un tour : envoyer un commentaire le transmet à
l'orchestrateur avant sa prochaine étape, sans interrompre l'appel de modèle ou l'outil en cours.
Le plugin `plugins/dsh-steer`, installé par `scripts/setup-profile.sh`, lit les lignes JSON
du fichier `HARNESS_STEER` créé par la session. Un commentaire arrivé après la dernière étape est perdu.

## Noms

Un modèle unique donne `sol` ; plusieurs agents du même modèle donnent `luna_1`, `luna_2`. Les noms d'équipe
sont aléatoires (années 80-90).

## Trois modes d'orchestration

| Mode | Fonctionnement | Politique |
|---|---|---|
| **Équipe** (`squad`, défaut) | l'orchestrateur compose des équipes d'agents qui discutent dans le forum et partagent un wiki | `dsh/orchestrator.md` |
| **Délégation** (`subagents`) | l'orchestrateur découpe l'objectif en tâches indépendantes et les confie en parallèle à des sous-agents qu'il choisit ; ils travaillent chacun de leur côté, sans discussion, ni équipe, ni forum, ni wiki ; il intègre et vérifie les résultats | `dsh/subagents.md` |
| **Seul** (`agent`) | l'orchestrateur est le seul à travailler, comme un agent unique, avec ses propres outils ; aucun sous-agent | `dsh/agent.md` |

Voir le tableau comparatif et les conseils d'usage dans le [README](../README.md#les-trois-modes). Le choix se fait dans le sélecteur du composeur (`orchestrator.mode` : `squad`, `subagents` ou `agent`). En mode délégation, le serveur forum n'expose aucun outil aux workers (`FORUM_OFF`), ce qui évite de leur facturer les
descriptions d'outils inutiles. Les règles de routage (modèles gratuits d'abord, mixité des fournisseurs, experts à la
demande) restent les mêmes en mode Équipe et en mode Délégation.
