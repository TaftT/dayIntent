---
name: technical-handoff
description: Write the handoff that tells the owner what you changed and what they need to understand. Use at the end of a feature or any significant change, and whenever the user asks for a handoff or summary of the work.
---

# Technical handoff

Produces or updates `docs/features/<feature-id>/handoff.md`. The owner may not have read the code. The
handoff is how they keep technical ownership, so write what they need to understand, not a diff summary.

## Small changes

For a small change (a refactor, a fix) do not write a new handoff. Update the existing feature handoff: add
changed or new files to `files:` and `## Files`, and touch `## What changed` or `## Risks` only if they are no
longer true. Then update `docs/files.json` and add a line to `docs/progress/log.md`.

## Steps

1. Find the feature id (see `docs/features/`). If the work belongs to no feature, create one with the
   `feature-planning` skill first, even a small one.
2. Look at what actually changed: `git diff` or `git log` for the work, not memory.
3. Write the file with frontmatter: `type: handoff`, `id: <feature-id>-handoff`, `feature: <feature-id>`,
   `status: draft` while you work and `final` when done, `date: YYYY-MM-DD` (today), optional
   `commit: <sha>`, and `files:` for the files that changed.
4. Use these sections, in this order:
   - `## What changed`: plain language, a few sentences. Behavior first, files second.
   - `## What you should understand`: a checklist of 3 to 7 items, each `- [ ] ` plus one idea the owner must
     hold to stay in control: why something is built the way it is, what would break it, what is easy to get
     wrong. No restating of what the code does line by line.
   - `## Risks`: what could go wrong, what is untested, what you were unsure of. Say "none known" only if true.
   - `## Files`: one line per important file: path and what it is for.
   - `## How to check`: exact steps or commands the owner can run to see it work.
5. Update `docs/files.json` for every file you changed (see the `file-summaries` skill).
6. Add an entry to `docs/progress/log.md`.
7. Run `node scripts/validate-docs.mjs`. Fix every error.

## Done when

- [ ] The validator passes, with no stale-summary warnings for files you changed.
- [ ] Every checklist item is a real idea, not a file name.
- [ ] The "How to check" steps work when copied as written.
