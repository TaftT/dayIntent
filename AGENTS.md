# AGENTS.md

Instructions for AI coding agents working in this repo.

<!-- aicoderwatch:begin -->
## Docs protocol (AICoderWatch)

This repo keeps docs that the owner can read and AICoderWatch can index. Read `docs/project.md` first; the spec is `docs/protocol.md`.
Anything outside the markers around this section belongs to the repo owner and is not managed by AICoderWatch.

### Required behaviors

- Write an implementation plan in `docs/features/<id>/plan.md` before significant changes, and wait for approval on big ones.
- Run `node scripts/validate-docs.mjs` before you call a task finished, and update affected docs and `docs/files.json` in the same change as the code.
- After each significant task, write `docs/features/<id>/handoff.md` using the technical-handoff skill. Skip this for small fixes.
- Record significant decisions in `docs/decisions/` with the options and tradeoffs.
- Ask for approval before schema changes, new services or new dependencies.
- Add or update tests for changed behavior, run them, and report the results honestly, including failures.
- Do not make unrelated changes without approval.

### Skills

Read the skill that matches your task before you start.

- `.agents/skills/idea-capture/SKILL.md`: capture and refine a feature idea
- `.agents/skills/feature-planning/SKILL.md`: plan a feature before building it
- `.agents/skills/technical-handoff/SKILL.md`: tell the owner what changed and what to understand
- `.agents/skills/file-summaries/SKILL.md`: keep a plain-language entry for each source file
- `.agents/skills/decision-records/SKILL.md`: record a choice between real alternatives
- `.agents/skills/test-reporting/SKILL.md`: name and report tests in plain language
- `.agents/skills/onboard/SKILL.md`: write the first docs for an existing repo
<!-- aicoderwatch:end -->
