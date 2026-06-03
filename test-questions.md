# Workshop Mode — Test Questions

## Already Tested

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

### 3. React App Performance — Natural Briefing (Custom Personas, Phases 1→3→4→End)
> *"I want to workshop something but I'm not sure how to frame it. We have a React app that's gotten slow and I don't know if the problem is architectural or just needs profiling."*

- **Team**: Custom personas created by facilitator (Perf, Arch, Lead, Priya)
- **Phases run**: 0 (Briefing conversation), 1 (Solo Diverge), 3 (Paired — skipped Phase 2), 4 (Yellow Hat + Black Hat), End
- **Covered**: Natural Phase 0 briefing flow, facilitator-proposed custom personas, phase skipping (1→3), multiple hat rounds (yellow + black), auto-nudge milestone detection, auto-nudge multi-round re-nudge fix
- **Bugs found**: Auto-nudge not firing for Phase 3+ (added diagnostic logging), multi-round nudge blocked in Phase 4 (fixed with contribution count tracking)
- **Also partially covers**: #4 (custom personas), #7 (multiple hat rounds)

---

## Untested — Expanding Coverage

### 4. Custom Personas (3 Custom Agents, Phases 1→4→End)
> *"Should our developer documentation live in the repo alongside code, or in a separate docs site?"*

- **Team**: 3 custom personas passed via tool params: "OSS Maintainer (10yr)", "Day-3 Hire", "Tech Writer"
- **Phases run**: 1 (Solo Diverge), 4 (Yellow Hat), End
- **Covered**: User-defined custom personas with special characters in names (parentheses, hyphens), persona file generation with sanitized filenames, agent names preserved correctly in DB and workshop board, 3-agent team
- **Bug found**: Pane title ordering fix needed (lock before set) — `allow-rename off` must come before `select-pane -T` to prevent pi from overriding
- **No functional bugs**

### 5. Odd Number of Agents in Pairing (Decision Team, Phases 1→3→4→End)
> *"What's the right level of test coverage for a fast-moving startup — and what kinds of tests matter most?"*

- **Team**: Decision (Proponent, Opponent, Analyst)
- **Phases run**: 1 (Solo Diverge), 3 (Paired — odd agent count), 4 (Black + Yellow hats), End
- **Covered**: 3-agent team with odd pairing (facilitator paired 2, gave 3rd independent role), pair isolation with mixed scopes, auto-nudge Phase 3→4, autonomous hat rounds
- **Bug found**: Facilitator forgot to prompt the paired agents after transition — only steered the unpaired Analyst. Required manual nudge. Suggests workshop_transition should auto-send phase prompts to all agents.

### 6. Phase 5 — Open Topology (Decision Team, Phases 1→4→5→End)
> *"Should we adopt TypeScript strictly across our Python-heavy data team, or keep Python and only use TypeScript for frontend?"*

- **Team**: Decision (Proponent, Opponent, Analyst)
- **Phases run**: 1 (Solo Diverge), 4 (Yellow Hat), 5 (Proposal and Refinement — open topology), End
- **Covered**: Open routing topology (contributions on `open` scope, broadcast to all), agents refining facilitator-drafted consensus proposal, three different topologies in one workshop (isolated → moderated → open), auto-nudge driving Phase 5 to completion, auto-phase-prompt working for Phase 5
- **No bugs found**

### 7. Multiple Hat Rounds in Phase 4 (Decision Team, Phases 1→4→End)
> *"Should we open-source our internal build tool?"*

- **Team**: Decision (Proponent, Opponent, Analyst)
- **Phases run**: 0 (Briefing), 1 (Solo Diverge), 4 (Yellow → Black → Green hats), End
- **Covered**: All three hats in sequence (9 hat_switch messages, 15 Phase 4 contributions), multi-round auto-nudge with contribution count tracking, contribution content included in nudge messages (eliminated facilitator's need to read tmux panes), facilitator pane focus fix after agent spawn
- **Bugs found**: Facilitator resorting to bash+tmux to read agent output (fixed by including contribution content in nudge messages), facilitator pane losing focus after agent spawn (fixed with select-pane)

### 8. Workshop with Codebase Context (Technical Team, Phases 1→4→End)
> *"Look at this repo's package.json and extension structure. Should we split the workshop-agent into a separately installable package?"*

- **Team**: Technical (Systems Thinker, Pragmatist, Integrator, DX Advocate)
- **Phases run**: 1 (Solo Diverge), 4 (Yellow → Black → Green hats), End
- **Covered**: Agents using `read`, `find`, `ls` tools to inspect actual repo files, code-informed contributions referencing specific files and modules, tool access working alongside workshop extension, auto-phase-prompt on transition (new feature), pane title fix via `ctx.ui.setTitle()`
- **Bug found**: Pane titles showing project name instead of agent name (fixed by setting title from inside agent session)

### 9. User Steering Mid-Phase (Technical Team, Phases 1→4→End)
> *"What's the best API authentication strategy for a public API with both free and paid tiers?"*

- **Team**: Technical (Systems Thinker, Pragmatist, Integrator, DX Advocate)
- **Phases run**: 1 (Solo Diverge), 4 (Yellow Hat + Black Hat with mid-phase steering), End
- **Covered**: Constraint injection at phase boundary (sent to all agents), targeted mid-phase inject to single agent (DX Advocate received 6-week deadline constraint), `/workshop pause` (stopped polling), `/workshop resume` (restarted), `/workshop status` command
- **Notes**: Facilitator chose to inject the "absorb" constraint immediately at the phase transition rather than deferring — this is valid facilitator judgment. Both broad and targeted steers delivered correctly via workshop_steer tool.
- **No bugs found**

### 10. Large Team — 6 Agents (Custom Personas, Phases 1→3→4→End)
> *"We need to redesign our hiring process for engineering. It's too slow and we're losing candidates."*

- **Team**: 6 custom agents (Recruiter, EM, NewHire, HR, CEO, Candidate)
- **Phases run**: 1 (Solo Diverge), 3 (Paired — 3 pairs), 4 (Yellow Hat), End
- **Covered**: Max team size (6 agents), 6-pane tmux grid layout (128×10 each), 3 simultaneous pairs with perfect isolation, all 6 agents responding in every phase, custom persona definitions via tool params, auto-nudge with 6-agent threshold
- **Bug found**: Pane titles not sticking — `allow-rename off` fix added to prevent pi from overriding `select-pane -T` (not verified in this run, needs retest)
