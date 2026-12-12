---
name: feature-planning
description: Write or update the requirements and plan for a feature before building it. Use when the user asks to plan, spec or scope a feature, or before a change that adds user-visible behavior.
---

# Feature planning

Produces `docs/features/<feature-id>/requirements.md` and `plan.md`. Exact fields and values are in
`docs/protocol.md`.

## Steps

1. Pick the feature id: short, kebab-case, a noun phrase (`github-sync`, not `add-sync-feature`). If
   `docs/features/<id>/` already exists, update it instead of creating a new one.
2. Read `docs/project.md`, `docs/plan.md` if present, and the requirements of any feature this one touches.
3. Write `requirements.md` with frontmatter `type: feature`, `id: <feature-id>`, `status: idea` or `planned`.
   Sections: `## Why`, `## What it does` (behaviors a user could check), `## Rules it must keep`,
   `## Out of scope for now`.
4. Write `plan.md` with frontmatter `type: plan`, `id: <feature-id>-plan`, `feature: <feature-id>`.
   Sections: `## Approach`, `## Steps` (numbered, each small enough to finish and check), and any data or
   interface tables the steps need. Add a small mermaid diagram only if it removes words.
5. List what the feature needs in `depends_on` (feature ids that must exist) and the files you expect to
   touch in `files` (only paths that exist now; add new ones when they exist).
6. If the plan changes a data shape, security rules, permissions or secrets, say so in a `## Needs approval`
   section and stop for the user's approval before building.
7. Run `node scripts/validate-docs.mjs`. Fix every error.
8. As you build, set `status: in-progress`, then `done` when the checks pass. Keep the plan true: edit it when
   the approach changes.

## Done when

- [ ] Both files exist with the frontmatter above and the validator passes.
- [ ] Someone who did not see the conversation could say what "done" means from `requirements.md`.
- [ ] Anything needing approval is flagged.
