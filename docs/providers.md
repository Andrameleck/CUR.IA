# Fournisseurs de modèles

CUR.IA accepte tous les types de fournisseurs : abonnements ou API, gratuits ou payants, hébergés ou locaux. Ils se
déclarent dans `config/providers.json` (fichier local, jamais publié) ou dans l'onglet ⚙ de l'extension.

## Aucun modèle précis n'est requis

CUR.IA ne dépend d'aucune marque ni d'aucun abonnement : **un seul modèle déclaré suffit** pour utiliser les trois modes
(Seul, Délégation, Équipe). L'orchestrateur peut être n'importe quel modèle de ta liste, et il construit ses agents
parmi les modèles disponibles, y compris des copies du même modèle. Les CLI `claude` et `codex` ne sont nécessaires que
si tu déclares un abonnement de ce type.

Exemple minimal, avec un seul modèle servi par une API compatible OpenAI :

```json
{
  "orchestrator": { "agent": "mon-modele", "effort": "medium", "mode": "squad" },
  "providers": [{ "id": "mon-api", "type": "openai", "api": "openai-completions", "baseURL": "https://mon-api.exemple/v1", "apiKeyEnv": "MON_API_KEY" }],
  "models": [{ "id": "mon-modele", "provider": "mon-api", "model": "nom-du-modele", "cost": "medium", "short": "modele",
    "strengths": "…", "weaknesses": "…", "tasks": "…" }]
}
```

Ce cas a été vérifié de bout en bout avec un faux serveur compatible OpenAI : l'orchestrateur lance des commandes en mode
Seul, lance un sous-agent en mode Délégation, et dispose des outils du forum en mode Équipe, sans aucun CLI installé.

## Deux familles

| Type | Accès | Authentification | Exemples |
|---|---|---|---|
| `claude`, `codex` | abonnement, via le CLI officiel | login du CLI dans un dossier de compte (`configDir`) | Claude Code, Codex |
| `openai` (« API ») | HTTP, quelle que soit la marque | variable d'environnement qui contient la clé (`apiKeyEnv`) | OpenAI, Anthropic, Gemini, Mistral, DeepSeek, Groq, xAI, OpenRouter, Together, Ollama, LM Studio, vLLM, llama.cpp, Open WebUI |

Le nom `openai` du type est historique : il désigne n'importe quelle API, pas seulement celle d'OpenAI.

## Un fournisseur API

| Champ | Rôle |
|---|---|
| `api` | protocole : `openai-completions` (défaut, le plus répandu), `openai-responses`, `anthropic-messages`, `google-generative-ai` |
| `baseURL` | adresse de l'API |
| `apiKeyEnv` | **nom** de la variable d'environnement qui contient la clé (jamais la clé) ; vide pour un serveur sans clé |

La clé se met dans `~/.config/curia/keys.env`, une ligne `NOM=clé` (par exemple `OPENAI_API_KEY=…`).

Dans l'onglet ⚙, le menu **Modèle de fournisseur** pré-remplit protocole, adresse et variable pour : OpenAI, Anthropic,
Google Gemini, Mistral, DeepSeek, Groq, xAI, OpenRouter, Together AI, Ollama, LM Studio et « autre serveur compatible
OpenAI ». Les adresses viennent de `lib/presets.json` : ce sont des valeurs courantes, à vérifier auprès du fournisseur.
Le bouton **Lister les modèles** interroge l'API (avec la clé) pour proposer les noms de modèles disponibles.

## Un modèle

Chaque modèle déclare son fournisseur, son nom, sa consommation (`cost` : `free`, `low`, `medium`, `high`) et sa
fiche (forces, faiblesses, tâches adaptées) que l'orchestrateur lit pour composer ses agents. Un modèle `free` est
choisi en priorité quand il suffit. Réglages utiles :
- `contextWindow` : taille de contexte. Défaut 128 000 pour un modèle payant, 32 768 pour un modèle gratuit (serveur local).
- `parallel` : nombre d'agents simultanés au maximum (serveur qui ne traite qu'une requête à la fois).

## Disponibilité et quotas

- Les serveurs **gratuits** parlant le protocole `openai-completions` (Ollama, vLLM, passerelles partagées) sont testés
  par une requête d'un token : un serveur muet ne reçoit pas de tâches.
- Les API **payantes** et les autres protocoles ne sont **pas** testées (cela coûterait de l'argent pour rien) : elles
  sont supposées disponibles. La liste « Quotas » affiche « API » pour elles ; un échec se voit au premier appel.
- Les jauges de quota existent seulement pour les abonnements Claude et Codex.
- Une API payante est facturée à l'usage : surveille la consommation chez le fournisseur. L'orchestrateur applique les
  mêmes règles de sobriété (modèles gratuits d'abord, expert seulement à la demande).

## Ce qui n'est pas pris en charge

Un abonnement dont le CLI n'est ni `claude` ni `codex` (par exemple Gemini CLI) ne se branche pas directement :
il faudrait un adaptateur dédié (voir `plugins/dsh-llm-claude-cli` comme modèle). Si le service offre aussi une API,
utilise-la.

## Importer depuis Zoo Code / Roo Code

```
node scripts/import-zoo.js export.json           # aperçu
node scripts/import-zoo.js export.json --apply   # fusion dans config/providers.json
```

L'export `settings.json` de Zoo/Roo Code (`providerProfiles.apiConfigs`) est lu profil par profil : le fournisseur est converti en préréglage CUR.IA, l'adresse et le modèle sont repris, ainsi que la taille de contexte quand elle est indiquée. **Les clés de l'export sont ignorées** : le script affiche la variable d'environnement à renseigner (`~/.config/curia/keys.env`). Les fournisseurs sans équivalent (Bedrock, Vertex, VS Code LM, OAuth…) sont listés comme ignorés.
