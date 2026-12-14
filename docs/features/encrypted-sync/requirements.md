---
id: encrypted-sync
type: feature
title: "Encrypted cloud sync"
status: done
depends_on: []
files: [src/firebase/crypto.js, src/firebase/keyStore.js, src/data/syncedRepository.js, src/firebase/config.js]
---

# Encrypted cloud sync

## Why
Use the same data on several devices without the cloud provider being able to read it.

## What it does
- Signing in is optional; with no Firebase settings the sync screens do not appear.
- Items sync only when switched on per item. Categories, groups and journal entries sync when signed in.
- Records are encrypted on the device before upload; only ciphertext and locked keys reach Firebase.
- A page refresh restores the saved non-extractable key; otherwise the app asks for the password.

## Rules it must keep
- A local save never waits for or fails because of the network (`syncedRepository.js`).
- A device must not overwrite newer cloud data (from the header of `syncEngine.js`; not re-verified in the engine body).

## Out of scope for now
Sharing an item with another person. `crypto.js` mentions it as a possible future use of per-record keys.
