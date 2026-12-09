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

## Noms

Un modèle unique donne `sol` ; plusieurs agents du même modèle donnent `luna_1`, `luna_2`. Les noms d'équipe
sont aléatoires (années 80-90).
