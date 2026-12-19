---
name: idea-capture
description: Capture, refine or move a feature idea in docs/features/<id>/idea.md. Use when the user describes a new idea, asks you to draft or refine an idea, or when an idea's stage changes.
---

# Idea capture

Produces `docs/features/<feature-id>/idea.md` (type `idea`). Exact fields and the draft rule are in `docs/protocol.md`
under "Idea docs".

## Steps

1. Pick the folder name: short, kebab-case, a noun phrase. If `docs/features/<id>/idea.md` exists, update it.
2. For a new idea write the file with frontmatter `id: <id>-idea`, `type: idea`, `title`, `stage: 0`, `author: ai`,
   `approved: false`, `updated: <now, UTC>`. Body: `# <title>`, then `## Why` (one or two lines), `## What` (short list),
   `## Open` (questions for the owner).
3. Any time you change the title or body of an existing idea: set `author: ai`, `approved: false` and `updated` to now.
   Never set `approved: true` yourself. Only the owner approves.
4. Change `stage` only when the work really moved: 1 once a plan exists, 3 when building starts, 4 when the handoff is
   written, 5 when it shipped. A stage change does not touch `approved`.
5. Ask the owner the open questions in the conversation, then record the answers in the body.
6. When the idea is ready to plan, hand over to the `feature-planning` skill. Reuse the same folder.
7. Run `node scripts/validate-docs.mjs`. Fix every error.

## Done when

- [ ] `idea.md` has the frontmatter above and the validator passes.
- [ ] `approved` is `false` unless the owner approved it, and `author` says who last wrote it.
- [ ] The owner could tell what the idea is from its first line.
