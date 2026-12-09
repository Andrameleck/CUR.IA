# Efficience des tokens

Objectif : une résolution vérifiée au moindre coût.

1. **Critère de fin et budget annoncés** avant le lancement ; arrêt dès que le critère est vérifié.
2. **Gratuit d'abord**, puis payant léger ; frontière seulement quand nécessaire ; experts sur demande.
3. **Équipes minces** : autant de membres que de parties indépendantes, le lead travaille aussi.
4. **Attentes par événements**, messages courts, pas de relecture d'un travail déjà vérifié.
5. **Mesure** : l'onglet Équipe affiche les tokens par agent et par équipe, orchestrateur compris. La plupart des tokens
   mesurés sont des lectures de cache (≈ 10,3 M sur 11,7 M dans un essai) : comparer avec prudence les tokens frais, mis en cache et les quotas d'abonnement.
6. **Quotas** : `claude -p /usage` et `codex app-server` (`account/rateLimits/read`) ; à compétence égale, l'orchestrateur prend le compte qui a le plus de marge.
