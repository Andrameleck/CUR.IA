# Token efficiency

Goal: a verified result at the lowest cost.

1. **Done criterion and budget stated** before launching; stop as soon as the criterion is verified.
2. **Free first**, then light paid models; frontier models only when needed; experts on demand.
3. **Lean teams**: as many members as there are independent parts, and the lead works too.
4. **Event-based waiting**, short messages, no re-reading of work already checked.
5. **Measurement**: the Team tab shows tokens per agent and per team, orchestrator included. Most measured tokens are
   cache reads (about 10.3 M of 11.7 M in one trial): compare fresh tokens, cached tokens and subscription quotas with care.
6. **Quotas**: `claude -p /usage` and `codex app-server` (`account/rateLimits/read`); between equally suited accounts,
   the orchestrator takes the one with the most headroom.
