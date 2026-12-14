---
name: decision-records
description: Record an architecture or product decision as an ADR. Use when you choose between real alternatives, pick a library or data shape, or reverse an earlier decision, and when the user says "decide", "we chose" or "why did we".
---

# Decision records

A decision record explains why the code is the way it is, so the owner and later agents do not undo it by
accident. One decision per file in `docs/decisions/`.

## Steps

1. Check `docs/decisions/` for an existing record on this topic. If one exists and still holds, link to it
   instead of writing another.
2. Pick the next number: highest `ADR-NNN` plus one, three digits. File name: `ADR-NNN-short-title.md`.
3. Frontmatter: `type: decision`, `id` = the file name lowercased without `.md` (`adr-002-use-node-test`),
   `title`, `status: proposed` or `accepted`, `date: YYYY-MM-DD`, optional `files:`. If this replaces an
   earlier decision, add `supersedes: <that id>` and set the old record's `status: superseded`.
4. Sections: `## Context` (the situation and the options considered), `## Decision` (what was chosen, in one
   short paragraph), `## Consequences` (what gets easier, what gets harder, what to watch).
5. Use `proposed` until the user agrees. Anything touching the Firestore data shape, security rules,
   permissions or secrets must be approved by the user before it is `accepted`.
6. Run `node scripts/validate-docs.mjs`.

## Done when

- [ ] The file name, `id` and number agree, and the validator passes.
- [ ] The alternatives you rejected are named, with the reason.
