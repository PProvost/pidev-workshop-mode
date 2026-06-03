# Workshop Mode — Test Questions

## Already Tested (after final bug fixes)

### 1. Technical Debt Strategy (Exploration Team, Phases 1→2→3→End)
> *"How should a small startup (10 engineers) approach technical debt? Should they pay it down systematically or only fix what hurts?"*

- **Team**: Exploration (Visionary, Skeptic, Builder, User Advocate)
- **Phases run**: 1 (Solo Diverge), 2 (Presentations), 3 (Paired Synthesis), End
- **Covered**: Isolation, presentation scope, pair isolation, response limits, phase transitions, pre-scan metadata fix, workshop board output, agent cleanup

### 2. Auth System Rewrite (Decision Team, Phases 1→4→End, skip 2,3)
> *"Should we rewrite our legacy authentication system from scratch, or incrementally migrate it?"*

- **Team**: Decision (Proponent, Opponent, Analyst)
- **Phases run**: 1 (Solo Diverge), 4 (Full Group — Yellow Hat), End
- **Covered**: Phase skipping, hat switching (yellow), 3-agent team, moderated scope, workshop_end synthesis

---

## Untested — Expanding Coverage

### 3. Natural Briefing Flow (Phase 0)
> *"I want to workshop something but I'm not sure how to frame it. We have a React app that's gotten slow and I don't know if the problem is architectural or just needs profiling."*

- **Tests**: Real Phase 0 conversation — facilitator asks questions, proposes personas, user negotiates the plan. No force-calling `workshop_launch`.

### 4. Custom Personas (not stock teams)
> *"Should our developer documentation live in the repo alongside code, or in a separate docs site?"*

- **Tests**: Facilitator creates custom personas (e.g., "Open Source Maintainer", "New Hire (Week 2)", "Tech Writer"). LLM generates persona definitions and passes them to `workshop_launch`.

### 5. Odd Number of Agents in Pairing (edge case)
> *"What's the right level of test coverage for a fast-moving startup — and what kinds of tests matter most?"*

- **Tests**: 3-agent team (decision team). Phase 3 pairing with an odd number — how does the facilitator handle the agent with no partner?

### 6. Phase 5 — Open Topology (never tested)
> *"We're debating whether to adopt TypeScript strictly across our Python-heavy data team. Some want gradual typing, some want to stay with Python, some want to rewrite critical services."*

- **Tests**: Run through to Phase 5 (Proposal and Refinement) with open routing topology. Agents refine a facilitator-drafted consensus proposal.

### 7. Multiple Hat Rounds in Phase 4 (only yellow tested)
> *"Should we open-source our internal build tool?"*

- **Tests**: Phase 4 with all three hats sequentially — Yellow (strengths), Black (risks), Green (creative alternatives). Multiple `workshop_hat_switch` calls in one phase.

### 8. Workshop with Codebase Context (agents reading files)
> *"Look at this repo's package.json and extension structure. Should we split the workshop-agent into a separately installable package?"*

- **Tests**: Agents using `read`, `find`, `ls` tools to inspect actual files before forming positions. Validates that agents have working tool access alongside the workshop extension.

### 9. User Steering Mid-Phase (absorb + inject)
> *"What's the best API authentication strategy for a public API with both free and paid tiers?"*

- **Tests**: Send steering messages mid-phase — one `absorb` (queued for next transition) and one `inject` (immediate). Also test `/workshop pause` and `/workshop resume`.

### 10. Large Team — 6 Agents (max size)
> *"We need to redesign our hiring process for engineering. It's too slow and we're losing candidates."*

- **Tests**: 6 custom agents (Recruiter, Engineering Manager, Recent Hire, HR, CEO, Candidate). tmux layout with 6 panes, paired phase with 3 pairs, context/cost at scale.
