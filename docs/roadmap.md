# Proposed changes

**None of this is implemented.** These are options for discussion, with what they would bring and cost. Effort figures
are rough estimates for one developer.

## Measure first

| Change | Benefit | Limits and risks | Effort | Extra tokens at run time |
|---|---|---|---|---|
| **1. Mission log**: one JSON file per mission (mode, models, tokens per agent, durations, messages by type, orchestrator wake-ups, refused posts) | makes any claim checkable; prerequisite for the rest | says nothing about success by itself | 0.5 to 1 day | none |
| **2. Benchmark runner**: run a list of tasks headlessly in each mode, apply the checks, produce a table | answers "is it useful?" | running it is expensive ([estimate](benchmark.md#cost-of-running-it)) | 1 to 2 days | only the runs themselves |
| **3. Ablation switches** to turn off the wiki or the forum separately | tests hypotheses H3 to H5 | the team protocol text must change with the switch, or agents chase missing tools; research use only | 1 day | none |

## Make the organisation match its description

| Change | Benefit | Limits and risks | Effort | Extra tokens |
|---|---|---|---|---|
| **4. Only the lead or orchestrator may post `decision` and `resolved`** | the hierarchy becomes real; no member can cut a debate short or close a mission | a stuck lead blocks until the orchestrator steps in | a few lines | a refused post costs one retry |
| **5. Separate forum identity for API members** | orchestrator-only actions can no longer be done by an API member | depends on whether dsh can give sub-agents their own MCP settings (not checked) | unknown, 1 to 3 days | none |
| **6. Editable policies for Delegation and Solo** | consistent with Team mode | three texts to maintain | 0.5 day | none |
| **7. Control writes against file ownership** (detect, or one git worktree per member) | no silent overwrites | members write through their own clients, so prevention is hard; worktrees add merge conflicts and require git | detection 1 day, worktrees 1 week or more | merges cost tokens |

## Memory

| Change | Benefit | Limits and risks | Effort | Extra tokens |
|---|---|---|---|---|
| **8. Archive the lines dropped from the wiki** in a file | nothing is lost | useless unless someone reads it | a few lines | none unless read |
| **9. Protected section for constraints and key decisions**, never dropped by age | an old but essential rule survives | can fill the wiki; needs its own cap | 0.5 day | a few hundred per read |
| **10. Mark entries as verified, hypothesis or decision** | limits the spread of unchecked claims | relies on agents tagging honestly | 0.5 day | negligible |

## Allocation

(Change 11, a reasoning level per agent, is now implemented: see [configuration](configuration.md#reasoning-levels).)

| Change | Benefit | Limits and risks | Effort | Extra tokens |
|---|---|---|---|---|
| **12. Token budget per mission** (warn, then stop) | the stated budget becomes real | stopping mid-work can waste everything spent; counts arrive with delay | 1 to 2 days | none |
| **13. Give the orchestrator past results** (success and tokens per model and kind of task) | allocation based on evidence, not on written profiles | needs change 1 and many runs; small samples mislead; task kinds are hard to define | 3 to 5 days | a few hundred per call |
| **14. A `modelFamily` field** in the model catalogue, used by the team rules | distinguishes model diversity from provider diversity | filled in by hand; "family" is a loose proxy for different failure modes | about 0.5 day | none |

## Isolation

| Change | Benefit | Limits and risks | Effort | Extra tokens |
|---|---|---|---|---|
| **15. Optional Docker container** for the orchestrator and the agents | protects the machine even with full access; packages installed by agents stay inside | needs Docker; Linux first; the image must hold each project's tools; the agents still reach the network and the account folders | 2 to 4 days | none |

A trained router, as in MasRouter, is **not** proposed: it needs training data CUR.IA does not have and would replace
the readable policy with an opaque model.

## Suggested order

1. Changes **1** and **2**, then the pilot benchmark: it shows whether the rest is worth doing.
2. Changes **4** and **8**: very small, and they remove gaps between description and behaviour.
3. Depending on the results: **3**, **9**, **12**.
