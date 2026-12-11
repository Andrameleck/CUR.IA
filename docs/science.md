# Why several agents? The evidence, for and against

MYRMIND lets AI agents split work, discuss it and review each other. This page says what published research supports,
what it contradicts, and which design choices in MYRMIND follow from it.

> **Read this first.** None of the studies below tested MYRMIND. They motivate or resemble its design; they do not prove
> that it works better on your tasks. MYRMIND has no benchmark of its own yet ([how to measure it](#measuring-it-yourself)).
> This is a selection, not a systematic review.

## Summary

| Question | Short answer |
|---|---|
| Can interaction between agents improve answers? | Yes, in several published settings |
| Does it always? | **No.** It often fails to beat a single well-prompted model, and can make results much worse |
| What does it cost? | A lot of tokens, unless it is bounded |
| When is it worth it? | Tasks that split into parts, and work that benefits from an independent check |
| When is it not? | Simple tasks, and strictly sequential ones |

## Vocabulary

MYRMIND is best described as a **policy-guided orchestrator of heterogeneous LLM agents**, with on-demand teams, typed
communication and a bounded shared memory. Each term below has limits.

| In MYRMIND | Research term | How far it applies |
|---|---|---|
| The orchestrator splits the goal | task decomposition | done by an LLM following instructions |
| A model is picked for each task | model selection, routing | a prompted choice from described profiles. **Not** a trained router, and nothing learns from past runs |
| Teams are created for a mission | dynamic team formation | applies |
| Models of several providers | heterogeneous agents | applies |
| Orchestrator, members | hierarchical multi-agent system | partly: the levels exist, but the orchestrator's authority is [mostly instruction](architecture.md#enforced-or-asked) |
| Hive: agents claim tasks and read each other's traces | stigmergy | partly: an orchestrator and direct messages remain ([details](#hive-mode-coordinating-through-traces)) |
| Forum | structured communication, *blackboard-inspired* shared workspace | not a full blackboard architecture: agents are woken by messages addressed to them, not selected by a controller from the board's content |
| Spec, tickets and lessons | shared external memory | unverified |
| Blocked waiting | event-driven activation | applies |
| Editable Markdown policy | policy-guided, centralised governance | applies to Team mode |

"Optimisation" would be too strong: saving tokens is an objective written in the policy and supported by limits, not an
algorithm that minimises a measured cost.

## The problem with a single agent

A model that checks its own work can be an unreliable reviewer.

- **It struggles to correct itself without outside feedback.** Huang et al. (ICLR 2024) found that models "struggle to
  self-correct their responses without external feedback", and that performance sometimes *degrades* after
  self-correction [[1]](#references). The study is about *intrinsic* self-correction of reasoning. A coding agent that
  runs tests or reads compiler errors does get external feedback, so this does not mean one agent cannot check its code.
- **It tends to favour its own writing.** Panickssery et al. (NeurIPS 2024) showed that models such as GPT-4 and Llama 2 can
  recognise their own outputs, and that this ability correlates with a preference for them when judging [[2]](#references). This argues for an independent evaluator; it does not show that a
  reviewer from another provider finds more bugs.
- **Self-reflection can lock in a first mistake.** Liang et al. (EMNLP 2024) call this *degeneration of thought*
  [[3]](#references).

```mermaid
flowchart LR
  subgraph S["🪞 Self-review"]
    A1("✍️ Model A writes") --> A2("🔁 Model A checks") --> A3("🙈 Likely the same<br/>blind spots")
  end
  subgraph C["🤝 Independent review"]
    B1("✍️ Model A writes") --> B2("🔍 Model B, another<br/>family, checks") --> B3("💬 Objection<br/>or approval") --> B4("⚖️ Orchestrator decides")
  end

  classDef agent fill:#2563eb,stroke:#1e3a8a,stroke-width:2px,color:#fff
  classDef warn fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#1f1300
  classDef good fill:#0d9488,stroke:#115e59,stroke-width:2px,color:#fff
  class A1,A2,B1,B2,B3 agent
  class A3 warn
  class B4 good
  style S fill:#f59e0b1a,stroke:#f59e0b,stroke-width:2px
  style C fill:#0d94881a,stroke:#0d9488,stroke-width:2px
```

## Evidence in favour

| Study | Finding | Scope |
|---|---|---|
| Du et al., ICML 2024 [[4]](#references) | Several model instances debating over rounds improved mathematical and strategic reasoning, and factual accuracy | reasoning and factuality tasks |
| Liang et al., EMNLP 2024 [[3]](#references) | Debate with a judge helped where self-reflection got stuck | translation, counter-intuitive arithmetic |
| Zhang et al., 2025 [[6]](#references) | Using **different** models consistently improved multi-agent debate | position paper, 9 benchmarks |

## Evidence against

This is the part that is often left out.

| Study | Finding |
|---|---|
| Choi et al., NeurIPS 2025 [[21]](#references) | On seven benchmarks, majority voting alone accounted for most of the gains usually credited to debate |
| Smit et al., ICML 2024 [[7]](#references) | Multi-agent debate "do[es] not reliably outperform" simpler strategies such as self-consistency or ensembling, and is hard to tune |
| Wang et al., ACL 2024 [[8]](#references) | A single agent with a strong prompt achieves almost the same results as the best discussion method; discussion helps mainly when the prompt has no examples |
| Zhang et al., 2025 [[6]](#references) | Debate methods often fail to beat single-agent baselines even while using much more compute |
| Cemri et al., 2025 [[9]](#references) | Over 1,600 traces from 7 frameworks: gains are often minimal; 14 recurring failure modes |
| Kim et al., 2026 [[10]](#references) | 260 configurations: compared with a single agent, results ranged from **+80.8 %** on decomposable financial reasoning to **−70.0 %** on sequential planning |

The conclusion is not "more agents is better". It is **"the right structure for the right task, at a bounded cost"**.

## Industrial evidence

Anthropic reports on its own research system (company blog, not peer reviewed) [[5]](#references):

- a lead agent with sub-agents beat a **single agent** by 90.2 % on an *internal research* evaluation;
- its multi-agent systems used about 15× more tokens than **a chat**;
- most coding tasks offer less to parallelise than research.

The two figures have different baselines. They do **not** mean "90 % better for 15 times the tokens of one coding agent".

## Debate is not coordination

| Debate, as most studies test it | Team work, as MYRMIND mostly uses it |
|---|---|
| several agents solve the **same** question | members usually hold **different** parts |
| answers are compared | intermediate results are combined |
| vote or convergence | coordination and arbitration |
| redundancy on purpose | specialisation |

So the finding that voting explains most of the gains of debate [[21]](#references) is a serious warning about the forum
as a debating place, but it does not measure the forum as a coordination tool. Neither use is proven here: they have to
be [tested separately](benchmark.md#what-can-be-tested).

## Hive mode: coordinating through traces

**Stigmergy** is the coordination of agents through signs they make and sense in a shared environment. The word was
coined by the entomologist Grassé in the 1950s to describe social insects; it has since been applied to humans and to
software agents [[22]](#references). With agents that reason, the traces can be shared artifacts they read and use on
purpose, called *cognitive stigmergy* [[23]](#references). Hive mode follows that idea: tickets, findings, dead ends and
observed file edits are what agents coordinate through.

| In Hive mode | Research it resembles | Where the analogy stops |
|---|---|---|
| Agents claim tasks from a shared graph and read each other's traces | Stigmergic coordination [[22]](#references), artifacts as the medium [[23]](#references) | The orchestrator writes the graph and can arbitrate: it is **not** purely decentralised |
| A remark about a file fades when that file changes | Transient marks in digital stigmergy [[24]](#references) | One simple rule; no strength or evaporation over time |
| The server observes file edits and shows them to the agents concerned | Coordinating coding agents by observing each other's actions [[25]](#references) | See below |
| Agents also talk to each other directly | — | Direct messages are not stigmergy; the cited results do not cover them |

Two recent studies test something close with language-model agents:

- Özaytürk and Buzluca (ESEM 2026) [[25]](#references): two identical agents sharing one Git workspace, each shown what
  the other does, resolved significantly more tasks than a single agent. Against two agents without that view, cost per
  resolved task fell by about 20 % and destructive concurrent edits by about 47 %. The authors also report, as
  preliminary, that **beyond two agents interference increases several-fold**. Their agents exchange no messages and
  have no orchestrator, unlike MYRMIND's.
- SwarmWorld (preprint, 2026) [[26]](#references): in a simulated world, agents sharing an environment built broader
  and more resilient sets of artifacts than the best of as many isolated searches, but isolated search stayed
  competitive for the single best artifact. Not a software development task.

Neither shows that Hive mode beats one agent on your work. We found no solid basis for the agents' **personalities**:
they are there to make the exchanges readable and pleasant, and no benefit on the result is claimed.

## How far this carries over to software development

Most studies above use reasoning, factual or instruction-following benchmarks, not changes to a real code base with
tests and tools. Studies on software development [[15]](#references) [[19]](#references) [[20]](#references) test
their own systems. Treat every transfer to MYRMIND as a hypothesis.

## What MYRMIND does about it

| Risk or finding | Design choice in MYRMIND | Enforced by |
|---|---|---|
| Multi-agent can hurt, notably on sequential tasks [[10]](#references) | Four modes: **Solo**, **Delegation**, **Team**, **Hive**. Below 3 independent parts the policy asks for one agent | you (mode) and the policy |
| Self-review is unreliable [[1]](#references) [[2]](#references) | Important work is reviewed by a model from **another provider** | policy |
| Diversity of models helps debate [[6]](#references) | A team of 3 or more must mix at least two providers, or justify not doing so. This is only a proxy: two providers can serve the same model | forum server |
| Debates cost tokens without reliable gain [[7]](#references) | Orchestrator asked to settle after 8 debate messages, further ones refused after 12; messages limited to 600 characters | forum server |
| Without central checking, errors are amplified [[10]](#references) | The orchestrator leads the team and checks the result against a stated "done" criterion | policy |
| Idle agents should not cost calls | A waiting agent is blocked on a tool call and makes no model call until a relevant event (or a 9-minute timeout) | forum server |
| Coordination failures between agents [[9]](#references) | A shared spec and one ticket per member: decisions, dead ends, interfaces | forum server |
| Expensive models for everything | Cheapest capable model first, strong models only as experts on demand. Routing between models has cut cost sharply elsewhere [[11]](#references) [[12]](#references) | policy |

"Policy" means an instruction the orchestrator is given: a model usually follows it, but nothing guarantees it.
"Forum server" means code that refuses or interrupts. Full list: [enforced or asked](architecture.md#enforced-or-asked).

The numbers (600 characters, 8 and 12 debate messages, 3 members) are engineering choices.
No cited study justifies these values; they are parameters to test.

```mermaid
sequenceDiagram
  actor H as 👤 You
  participant O as 🧠 Orchestrator
  participant L as 🛠️ Member (model A)
  participant M as 🛠️ Member (model B)
  H->>O: goal
  O->>O: split, choose models, state "done" criterion
  O->>L: task
  O->>M: task
  M->>L: proposal (forum)
  L->>M: objection
  M->>L: revised proposal
  O->>M: decision if needed (copied to the spec)
  Note over L,M: bounded debate, then work
  M->>L: result to review
  L->>O: report
  M->>O: report
  O->>O: check against the criterion
  O->>H: verified result and token count
```

## Related work

Systems and ideas close to parts of MYRMIND. **Resemblance is not validation**: results belong to the cited systems.

| Work | What it studies | Link with MYRMIND | Where the analogy stops |
|---|---|---|---|
| MasRouter, ACL 2025 [[12]](#references) | Routing LLMs inside multi-agent systems: collaboration mode, roles, model per agent | MYRMIND also chooses organisation and models | MasRouter trains a router; MYRMIND prompts an LLM with a policy, and **you** pick the mode |
| Kim et al., 2026 [[10]](#references) | Single agent against several architectures | Supports offering several modes | Different tasks and architectures; none is MYRMIND's |
| Han & Zhang, 2025, preprint [[13]](#references) | LLM agents sharing a blackboard, picked according to its content; competitive with fewer tokens | Shared forum, selective activation | No controller picks MYRMIND's agents from the board |
| Hayes-Roth, 1985 [[16]](#references) | Blackboard architecture for control | Historical background of shared workspaces | Predates LLMs; cited for the concept (full text not read) |
| AgentPrune, 2024 [[14]](#references) | Pruning the communication graph: 28.1 % to 72.8 % fewer tokens on six benchmarks | Motivates restricting who reads what | MYRMIND uses fixed addressing rules and limits, no learned pruning. **These figures say nothing about MYRMIND** |
| Experiential Co-Learning, ACL 2024 [[15]](#references) | Software agents reusing experience from past trajectories | Lessons and dead ends passed on to later teams | MYRMIND keeps a few free-text lines; nothing is learned or retrieved by similarity |
| AutoGen, 2023 [[17]](#references) | Applications built from conversing agents, with humans in the loop | Agents converse, you can join | A general programming framework |
| Magentic-One, 2024 [[18]](#references) | An orchestrator that plans, tracks and re-plans for specialised agents | Central orchestrator that replaces and arbitrates | Fixed set of specialists; MYRMIND builds agents on demand |
| MetaGPT, ICLR 2024 [[19]](#references) and ChatDev, ACL 2024 [[20]](#references) | Software development by agents with roles and structured processes | Grades, file ownership, protocol | Their processes are predefined; MYRMIND's team is decided per mission |

## Choosing a mode

```mermaid
flowchart TD
  Q1{"Several parts?"} -- No --> SOLO("🧍 <b>Solo</b><br/>cheapest")
  Q1 -- Yes --> Q2{"Do the parts depend<br/>on each other?"}
  Q2 -- "No, independent" --> DEL("🔀 <b>Delegation</b><br/>parallel, no discussion")
  Q2 -- "Yes, shared decisions" --> TEAM("🤝 <b>Team</b><br/>discussion, review, tickets")

  classDef question fill:#ede9fe,stroke:#7c3aed,stroke-width:2px,color:#2e1065
  classDef solo fill:#0d9488,stroke:#115e59,stroke-width:2px,color:#fff
  classDef deleg fill:#2563eb,stroke:#1e3a8a,stroke-width:2px,color:#fff
  classDef team fill:#7c3aed,stroke:#4c1d95,stroke-width:2px,color:#fff
  class Q1,Q2 question
  class SOLO solo
  class DEL deleg
  class TEAM team
```

## Measuring it yourself

Claims are cheap; here is a test that would settle it for your work.

1. Pick 10 to 20 tasks from your own projects, each with an objective check (tests that pass, an expected output).
2. Run each task in **Solo**, **Delegation**, **Team** and **Hive**, with the same models available, several times.
3. Record: success rate, total tokens (shown in the Team tab), wall-clock time.
4. Compare **success at a given budget** and **tokens per solved task**, not just success rate.

Expect Solo to win on small tasks. If Team never wins on your large ones, use Solo: that is a valid result.
Results are welcome as issues on the repository. The full protocol, with hypotheses and what MYRMIND does not record
yet, is in [benchmark.md](benchmark.md).

## References

1. J. Huang et al. *Large Language Models Cannot Self-Correct Reasoning Yet*. ICLR 2024. <https://arxiv.org/abs/2310.01798>
2. A. Panickssery, S. Bowman, S. Feng. *LLM Evaluators Recognize and Favor Their Own Generations*. NeurIPS 2024. <https://doi.org/10.52202/079017-2197>
3. T. Liang et al. *Encouraging Divergent Thinking in Large Language Models through Multi-Agent Debate*. EMNLP 2024. <https://arxiv.org/abs/2305.19118>
4. Y. Du et al. *Improving Factuality and Reasoning in Language Models through Multiagent Debate*. ICML 2024. <https://proceedings.mlr.press/v235/du24e.html>
5. Anthropic. *How we built our multi-agent research system*. Engineering blog, 2025. <https://www.anthropic.com/engineering/multi-agent-research-system>
6. H. Zhang et al. *Stop Overvaluing Multi-Agent Debate: We Must Rethink Evaluation and Embrace Model Heterogeneity*. 2025. <https://arxiv.org/abs/2502.08788>
7. A. Smit et al. *Should we be going MAD? A Look at Multi-Agent Debate Strategies for LLMs*. ICML 2024, PMLR 235. <https://proceedings.mlr.press/v235/smit24a.html>
8. Q. Wang et al. *Rethinking the Bounds of LLM Reasoning: Are Multi-Agent Discussions the Key?* ACL 2024. <https://aclanthology.org/2024.acl-long.331/>
9. M. Cemri et al. *Why Do Multi-Agent LLM Systems Fail?* 2025. <https://arxiv.org/abs/2503.13657>
10. Y. Kim et al. *Capable language models can outgrow the benefits of collaboration*. Nature Machine Intelligence 8, 1157–1172, 2026. <https://doi.org/10.1038/s42256-026-01268-y> (preprint, entitled *Towards a Science of Scaling Agent Systems*: <https://arxiv.org/abs/2512.08296>; the figures quoted here come from the preprint abstract)
11. L. Chen, M. Zaharia, J. Zou. *FrugalGPT: How to Use Large Language Models While Reducing Cost and Improving Performance*. 2023. <https://arxiv.org/abs/2305.05176>
12. Y. Yue et al. *MasRouter: Learning to Route LLMs for Multi-Agent Systems*. ACL 2025. <https://aclanthology.org/2025.acl-long.757/>
13. B. Han, S. Zhang. *Exploring Advanced LLM Multi-Agent Systems Based on Blackboard Architecture*. arXiv preprint, 2025. <https://arxiv.org/abs/2507.01701>
14. G. Zhang et al. *Cut the Crap: An Economical Communication Pipeline for LLM-based Multi-Agent Systems*. arXiv, 2024. <https://arxiv.org/abs/2410.02506>
15. C. Qian et al. *Experiential Co-Learning of Software-Developing Agents*. ACL 2024. <https://aclanthology.org/2024.acl-long.305/>
16. B. Hayes-Roth. *A Blackboard Architecture for Control*. Artificial Intelligence 26(3), 1985. <https://doi.org/10.1016/0004-3702(85)90063-3>
17. Q. Wu et al. *AutoGen: Enabling Next-Gen LLM Applications via Multi-Agent Conversation*. arXiv, 2023. <https://arxiv.org/abs/2308.08155>
18. A. Fourney et al. *Magentic-One: A Generalist Multi-Agent System for Solving Complex Tasks*. arXiv preprint, 2024. <https://arxiv.org/abs/2411.04468>
19. S. Hong et al. *MetaGPT: Meta Programming for A Multi-Agent Collaborative Framework*. ICLR 2024. <https://proceedings.iclr.cc/paper_files/paper/2024/hash/6507b115562bb0a305f1958ccc87355a-Abstract-Conference.html>
20. C. Qian et al. *ChatDev: Communicative Agents for Software Development*. ACL 2024. <https://aclanthology.org/2024.acl-long.810/>
21. H. K. Choi, X. Zhu, S. Li. *Debate or Vote: Which Yields Better Decisions in Multi-Agent Large Language Models?* NeurIPS 2025. <https://proceedings.nips.cc/paper_files/paper/2025/hash/934252acd87f254d5d4672fbde283bd2-Abstract-Conference.html>
22. H. Van Dyke Parunak. *A Survey of Environments and Mechanisms for Human-Human Stigmergy*. In Environments for Multi-Agent Systems II, LNCS, 163–186, Springer, 2006. <https://doi.org/10.1007/11678809_10>
23. A. Ricci, A. Omicini, M. Viroli, L. Gardelli, E. Oliva. *Cognitive Stigmergy: Towards a Framework Based on Agents and Artifacts*. In Environments for Multi-Agent Systems III, LNCS, 124–140, Springer. <https://doi.org/10.1007/978-3-540-71103-2_7>
24. R. Schubotz, T. Spieldenner, M. Chelli. *stigLD: Stigmergic Coordination in Linked Systems*. Mathematics 10(7), 1041, 2022. <https://doi.org/10.3390/math10071041>
25. H. Özaytürk, F. Buzluca. *Coordinating Agents on a Shared Git Workspace: An Empirical Study of Action-Space Observation for Agentic Software Engineering*. ESEM 2026, LIPIcs 394, 18:1–18:20. <https://doi.org/10.4230/LIPIcs.ESEM.2026.18>
26. S. Pal, F. Y. Wang, M. J. Buehler. *SwarmWorld: Stigmergic technological evolution in societies of language-model agents*. arXiv preprint, 2026. <https://arxiv.org/abs/2608.26081>

Figures are those given in each source's abstract or page, under that source's own conditions. Sources were checked
against their abstract or record pages, not read in full. A venue is named only where an official page or the earlier
check confirmed it; otherwise the arXiv version is cited.
