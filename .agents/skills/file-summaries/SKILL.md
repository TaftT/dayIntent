---
name: file-summaries
description: Write or refresh entries in docs/files.json, the registry of what each source file is for. Use after creating or changing source files, or when the validator reports a stale or missing summary.
---

# File summaries

`docs/files.json` is how the app explains each file in plain language. Format is in `docs/protocol.md`.

## Steps

1. Find what needs work: `node scripts/validate-docs.mjs`. "stale" means the file changed since its summary;
   "no entry" means a source file is missing.
2. For each file, **read the file now**. Do not edit a summary from memory or from the old text.
3. Write the entry:
   - `summary`: one or two sentences a non-programmer could follow. Say what it is for, not how it works.
   - `responsibilities`: 1 to 5 short lines, each a job the file does.
   - `module`: a short group name. Reuse the names already in the registry.
   - `features`: ids of the features it serves (folders in `docs/features/`), or `[]`.
4. Set `blobSha` to the output of `git hash-object <path>`, run **after** your last edit to that file.
5. Remove entries for files that no longer exist.
6. Run the validator again. Fix errors; the stale and missing warnings for your files must be gone.

## Rules

- Never update `blobSha` without re-reading the file. The SHA means "this summary matches this version".
- Do not register lockfiles, generated output or images.
- Keep the JSON formatted with 2 spaces and a trailing newline, so diffs stay small.

## Done when

- [ ] The validator passes and no warning mentions a file you touched.
