# Benchmark protocol

**Status: a protocol. No benchmark has been run, and MYRMIND claims no measured gain.**

The question: *which organisation of agents solves a task with sufficient quality at the lowest resource cost?*

## Formulation

Among organisations π (mode, models, policy), minimise tokens T(π), money C(π) and latency L(π), subject to a quality
Q(π) at least equal to a threshold Q_min. These are several objectives: report them separately rather than as one
score. Tokens, API cost, subscription quota and local compute are different resources.

Primary measures:
- **success rate at a fixed token budget**;
- **tokens per solved task** (failed runs included in the numerator).

A ratio such as quality per token may be shown, never alone: it rewards cheap, insufficient answers.

## What can be tested

| | Question | With MYRMIND today |
|---|---|---|
| H0 | Do Delegation or Team beat Solo, and on which tasks? | **yes**: switch the mode |
| H1 | Is a mixed-provider team more efficient than a single-provider one? | yes: restrict the declared models |
| H2 | Does the forum improve success at equal budget? | partly: Delegation against Team also changes the hierarchy and the shared tickets |
| H3 | Do the shared spec and tickets reduce redundant analysis? | no: they cannot be switched off alone |
| H4 | Does the hierarchy lower coordination cost? | no: a team is always led by the orchestrator |
| H5 | Do forum and tickets reinforce each other? | no: needs both switches |
| H6 | Do policy instructions change how work is organised? | yes, in Team mode: edit the policy |
| H7 | Is there a best team size per kind of task? | partly: size can only be requested in the prompt |
| H8 | Does model allocation improve with past measurements? | no: no history is used |

**Debate and coordination are different effects.** On tasks where several agents answer the same question, compare
the forum with a simple vote between independent answers; on tasks split into interdependent parts, measure whether
messages prevent integration errors. A result on one says little about the other.

H1 compares *providers*. To study diversity of *models*, record the model family of each agent: two providers can serve
the same model.

H3 to H5 need the switches described in the [roadmap](roadmap.md). The intended ablation:

| Configuration | Forum | Tickets |
|---|---|---|
| A: reference | no | no |
| B: communication | yes | no |
| C: memory | no | yes |
| D: both | yes | yes |

## Protocol

1. **Tasks**: 10 to 20, each with an automatic check (hidden tests, expected output), spread over three kinds:
   small and self-contained, several independent parts, interdependent parts. Fix them before the first run.
2. **Fixed conditions**: same models, model versions, MYRMIND and dsh versions, policy file, time limit and token
   budget. MYRMIND does not enforce a token budget yet: the runner must stop the run, or the overrun must be reported.
   Each run starts from a clean copy of the project, with an empty `.forum` (lessons would leak between runs).
   Each mode has its own instructions, so a difference between modes includes the effect of those texts: keep them
   unchanged and publish them with the results.
3. **No human in the loop**: the prompt must tell the orchestrator to go ahead without asking, neither for approval
   nor framing questions. State the tasks completely, so that no decision is left open.
4. **Repetitions**: models are not deterministic. Randomise the order. 3 runs per task and mode are enough for a
   pilot, not for a firm conclusion: size the full campaign from the spread seen in the pilot.
5. **Judging**: automatic checks only for success, independent from the agents (tests they cannot see or edit). If
   quality is graded by a model, use one that took no part, and hide which mode produced the answer.
6. **Reporting**: per kind of task, with the spread across repetitions; failures and retries listed, not dropped. Report
   fresh input, cached input and output tokens separately.

## Two campaigns

| Campaign | Tickets and lessons | Question |
|---|---|---|
| **Cold start** | emptied before each run (the protocol above) | which mode is better with no prior memory? |
| **Longitudinal** | kept across a fixed sequence of related tasks in one project | does efficiency improve as lessons accumulate? |

The longitudinal campaign needs a control (the same sequence with the memory emptied each time) and several task
orders, since an easier later task would look like learning.

## Classifying failures

For each failed run, read the thread and label the cause with the three categories of Cemri et al.
([reference 9](science.md#references), 14 detailed modes): system design, misalignment between agents, task
verification. The mechanisms below are *possible* answers to these failures; none has been shown to work.

| Failure to look for | Mechanism meant to limit it |
|---|---|
| responsibilities badly split | decomposition, roles, file ownership |
| work or dead ends repeated | spec and tickets |
| agents diverge | forum, arbitration |
| endless discussion | debate limits |
| wrong result accepted | "done" criterion, cross-provider review |
| stops too early or stalls | orchestrator supervision |

## Measures

| Measure | Available today |
|---|---|
| Input, cached and output tokens per agent | yes |
| Orchestrator tokens | yes (input and output; cache not separated) |
| Duration per agent | start and end are recorded |
| Messages by type, debates, decisions | yes, from the thread files |
| Subscription quota used | coarse percentages |
| Success of the task | no: supplied by your check |
| Money | no: compute it from provider prices |
| Reasoning tokens separately | no |
| Useless wake-ups, redundant messages, propagated errors | no: needs manual review of threads |

## Running it

There is no benchmark runner yet. A headless one is feasible without changing the engine: `vscode/session.js` has no
VS Code dependency and `scripts/ci/test-extension.js` already uses it to run a mission and read the result.

## Cost of running it

Rough orders of magnitude, from the estimates written in the policy and not from measurements: a Solo run well under
1 million tokens, a Delegation run around 1 million, a Team run several million, mostly cache reads. A full campaign
(15 tasks × 3 modes × 3 repetitions = 135 runs) is therefore likely to cost **hundreds of millions of tokens**. Start
with a pilot (5 tasks × 3 modes × 1 run) to check the tasks and learn the real figures.
