# Docs protocol v1

The rules for the docs that coding agents write and AICoderWatch reads. The app runs no AI: agents write
these files, `scripts/validate-docs.mjs` checks them, and the app parses and renders them (M2 onward).
If this file and the validator disagree, fix the validator or this file in the same change.

Agents do not need to read all of this. Read the skill for your task in `.agents/skills/` first; come here
for exact field names and values.

## Layout

```
AGENTS.md                              instructions for any agent (template: docs/templates/AGENTS.template.md)
.agents/skills/<skill>/SKILL.md        step-by-step recipes for agents
docs/
  project.md                           what the project is, who it is for, current focus
  files.json                           registry: source file -> summary, responsibilities, module, features
  architecture/<topic>.md
  features/<feature-id>/
    requirements.md                    type: feature
    plan.md                            type: plan
    handoff.md                         type: handoff
  decisions/ADR-NNN-<slug>.md          type: decision
  technical-debt/<id>.md               type: debt
  progress/                            free-form logs; not parsed
```

Only `docs/project.md`, `architecture/`, `features/`, `decisions/` and `technical-debt/` are protocol docs.
Everything else under `docs/` (this file, `plan.md`, `design*`, `progress/`, `templates/`) is ignored by the
validator and the app.

## Frontmatter

Every protocol doc starts with a YAML block between `---` lines. Only a small YAML subset is allowed so the
app can parse it without running anything:

- `key: value` scalars (strings may be quoted with `"` or `'`; a `#` after a space starts a comment)
- inline lists: `[a, b, c]`
- block lists: `key:` followed by `  - item` lines
- dates as `YYYY-MM-DD`
- no nesting, anchors, multi-line strings or tags

### Fields

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | always | Unique in the repo, kebab-case (`a-z`, `0-9`, `-`). Rules per type below. |
| `type` | always | `project`, `architecture`, `feature`, `plan`, `handoff`, `decision`, `debt`. Must match the folder. |
| `title` | always | Plain-language name shown in the app. |
| `status` | always | Allowed values depend on `type`. |
| `depends_on` | optional | List of feature ids this one needs. Every id must exist. |
| `files` | optional | List of repo paths the doc is about. Every path must exist. |
| `feature` | `plan`, `handoff`; optional on `debt` | The feature id this doc belongs to. |
| `date` | `handoff`, `decision` | `YYYY-MM-DD` the doc was written or decided. |
| `commit` | optional on `handoff` | Short or full SHA the handoff describes. |
| `supersedes` | optional on `decision` | Decision id this replaces. |

### Types

| Type | Location | `id` | `status` values |
| --- | --- | --- | --- |
| `project` | `docs/project.md` | `project` | `active`, `archived` |
| `architecture` | `docs/architecture/<topic>.md` | `architecture-<topic>` (topic = file name) | `draft`, `current`, `outdated` |
| `feature` | `docs/features/<id>/requirements.md` | the folder name `<id>` | `idea`, `planned`, `in-progress`, `done` |
| `plan` | `docs/features/<id>/plan.md` | `<id>-plan` | `idea`, `planned`, `in-progress`, `done` |
| `handoff` | `docs/features/<id>/handoff.md` | `<id>-handoff` | `draft`, `final` |
| `decision` | `docs/decisions/ADR-NNN-<slug>.md` | the file name, lowercased, without `.md` | `proposed`, `accepted`, `superseded`, `deprecated` |
| `debt` | `docs/technical-debt/<id>.md` | the file name without `.md` | `open`, `resolved` |

Example:

```yaml
---
id: github-sync
type: feature
title: Sync a repo from GitHub
status: done
depends_on: []
files: [functions/src/sync.ts]
---
```

### Body conventions

- Write for someone who owns the product but did not write the code. Plain language first; name files and
  functions second.
- Use `##` headings for sections. The app reads aloud section by section, so keep each section standalone.
- Mermaid diagrams go in fenced ```` ```mermaid ```` blocks. Keep them small.
- Handoffs use these sections, in this order: `## What changed`, `## What you should understand`,
  `## Risks`, `## Files`, `## How to check`. "What you should understand" is a checklist (`- [ ] ...`) that
  M4 turns into the Knowledge page.

## File registry: `docs/files.json`

```json
{
  "version": 1,
  "files": {
    "functions/src/verify.ts": {
      "summary": "Checks that a webhook really came from GitHub.",
      "responsibilities": ["Compare the signature header with an HMAC of the raw body"],
      "module": "functions/webhook",
      "features": ["github-sync"],
      "blobSha": "d1f7ca0d694af78afe30c67c504172c27a65a416"
    }
  }
}
```

- Keys are repo-relative paths with forward slashes. Every key must exist.
- `summary`: one or two plain-language sentences. `responsibilities`: 1 to 5 short lines.
- `module`: a short group name such as `functions/webhook` or `web/app`. Reuse existing names.
- `features`: feature ids; every id must exist. Use `[]` if none.
- `blobSha`: the git blob SHA of the file **at the time the summary was written** (`git hash-object <path>`).
  When the file changes, the summary is stale until the agent re-reads the file, rewrites the summary and
  updates `blobSha`. Do not update `blobSha` without re-reading the file.
- Registered files: source code and security-relevant config (`firestore.rules`). Skip lockfiles, generated
  output and images.

## Test reports

CI uploads a JUnit XML file as an artifact named `junit-report` (see `.github/workflows/ci.yml`). M5 reads it.

- Name tests in plain language: `rejects a webhook with a bad signature`.
- Start each top-level suite name with the feature id in square brackets: `[github-sync] signature check`.
  The app groups results by that tag.

## Validation

```
node scripts/validate-docs.mjs            # errors fail (exit 1), warnings do not
node scripts/validate-docs.mjs --strict   # warnings fail too
```

Errors: missing or invalid frontmatter, bad field values, duplicate ids, id/folder mismatches, unresolved
`depends_on`, `feature` or `features` ids, missing paths. Warnings: stale or missing `blobSha`, and source
files with no registry entry.
