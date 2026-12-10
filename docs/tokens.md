# Token efficiency

Goal: a verified result at the lowest cost. This is a design objective: the savings have **not been measured**
([benchmark protocol](benchmark.md)). Points 1 to 3 are instructions to the orchestrator, not limits enforced by code.

1. **Done criterion and budget stated** before launching; stop as soon as the criterion is verified.
2. **Free first**, then light paid models; frontier models only when needed; experts on demand.
3. **Lean teams**: as many members as there are independent parts, and the orchestrator only steps in when needed.
4. **Event-based waiting** and message limits (enforced by the forum server); no re-reading of work already checked.
5. **Measurement**: the Team tab shows tokens per agent and per team, orchestrator included. Most measured tokens are
   cache reads (about 10.3 M of 11.7 M in one trial): compare fresh tokens, cached tokens and subscription quotas with care.
6. **Questions early**: a few questions before the work (and from members during it) cost some calls; the intent is to
   avoid redoing work built on a wrong guess.
7. **Quotas**: `claude -p /usage` and `codex app-server` (`account/rateLimits/read`); between equally suited accounts,
   the orchestrator is asked to take the one with the most headroom.

## What is recorded

Per agent: input tokens (cached ones included), cached tokens, output tokens; for the orchestrator, input and output
per request. Not recorded: money, reasoning tokens as a separate count, or whether the task succeeded. Counts live in
the extension's conversation history; there is no export.
