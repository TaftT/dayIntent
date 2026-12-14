---
id: account-recovery
type: feature
title: "Forgotten-password recovery"
status: done
depends_on: [encrypted-sync]
files: [src/sync/keyRecovery.js, src/firebase/crypto.js]
---

# Forgotten-password recovery

## Why
A new password produces a different key, so a password reset alone cannot open data already in the cloud.

## What it does
- While you know your password you can create a recovery key (32 letters and digits). It is shown once and never stored.
- With the recovery key and a new password you get the original key back; the new password then opens it.
- Changing your password rewrites only the stored key wrap; no record is re-encrypted.

## Rules it must keep
- Sign-in and unlock must go through `resolveMasterKey`.
- If no recovery key was ever created, the data cannot be recovered (`NoRecoveryKeyError`).

## Out of scope for now
Unknown.
