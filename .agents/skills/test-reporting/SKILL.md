---
name: test-reporting
description: Write tests so CI produces a JUnit report the app can read, grouped by feature. Use when adding or changing tests, setting up tests in a repo, or when asked to report test results.
---

# Test reporting

CI uploads `junit.xml` as an artifact named `junit-report`. The app groups results by feature and shows each
test's name to the owner, so names matter. Rules are in `docs/protocol.md`.

## Writing tests

1. Name each test as a plain-language sentence about behavior: `rejects a webhook with a bad signature`, not
   `test1` or `verifySignature returns false`.
2. Start every top-level suite name with the feature id in brackets: `describe("[github-sync] signature check", ...)`.
   The id must be a folder in `docs/features/`.
3. In `functions/`, tests live next to the code as `src/*.test.ts` and use `node:test` and `node:assert/strict`.
   No new test libraries without asking.
4. Test behavior the owner cares about: security checks, data-shape rules, things that broke before.
   Do not test that a mock was called.

## Running them

```
cd functions; npm test
```

This builds, runs the tests, prints a readable result and writes `functions/junit.xml`. A failing test must
fail the command. Never delete or skip a failing test to make CI green; report it in the handoff instead.

## In CI

`.github/workflows/ci.yml` runs the docs validator and the tests, then uploads `junit.xml` even when tests fail
(`if: always()`). If you add another test suite, write its JUnit file and add it to the artifact.

## Done when

- [ ] `npm test` passes locally and `functions/junit.xml` exists.
- [ ] Every suite name carries a valid `[feature-id]` tag.
- [ ] New or changed behavior has at least one test, or the handoff says why not.
