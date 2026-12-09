# Architecture

```
VS Code (extension CUR.IA, webview)
   │  spawn, variables HARNESS_*
   ▼
dsh (profil agents-cli) ── orchestrateur : CLI officiel claude ou codex (plugins/dsh-llm-claude-cli)
   │                          sorties JSON structurées, outils agent_* et forum_*
   ├── workers Claude / Codex : sous-agents officiels (plugins dsh-subagent-*)
   ├── workers gratuits : modèles OpenAI-compatibles, sessions `spawn` dans le bac à sable dsh
   └── forum MCP (forum/server.mjs) ── fils Markdown dans <projet>/.forum
```

## Composants

- **`config/providers.json`** : source unique. `lib/config.js` génère `dsh/agents.patch.yml`, `dsh/orchestrator.model.yml` et la politique `dsh/orchestrator.generated.md` (liste des agents triée gratuits → coûteux, quotas).
- **Orchestrateur** : transcript sans état renvoyé à chaque étape, sortie JSON avec `tool_calls`. Garde-fous : rappel de protocole, rejet des affirmations « outils indisponibles » sans appel, une relance.
- **Workers** : un agent par couple modèle/numéro ; identité du forum portée par `HARNESS_AGENT`.
- **`plugins/dsh-agent-status`** : mesure des tokens par agent, injection des dossiers accessibles (`HARNESS_WRITABLE`).
- **Forum** : serveur MCP stdio, voir [forum.md](forum.md).
- **Extension** : `extension.js` (hôte), `session.js` (processus dsh, état), `media/` (interface).

## Sécurité

- Les workers locaux sont confinés par le bac à sable dsh (`workspace-write`, racine = projet) ; l'approbation interactive échoue fermée en mode sans tête.
- Dossiers hors projet : une fenêtre demande l'autorisation, une seule fois ou toujours ; ils sont transmis via `HARNESS_WRITABLE`.
- Les workers Claude refusent par défaut les outils non listés (`canUseTool`) ; Codex tourne en `read-only` côté orchestrateur.
- Aucune clé ni jeton dans le dépôt.

## Polices

L'interface embarque trois polices sous licence SIL OFL (`vscode/media/fonts/`, licence dans `OFL.txt`) :
Cinzel (titres et onglets, capitales d'inscriptions romaines), Share Tech Mono (libellés techniques) et
Source Serif 4 (texte des réponses). Sous-ensembles latins en WOFF2.
