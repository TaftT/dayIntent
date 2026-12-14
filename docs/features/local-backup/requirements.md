---
id: local-backup
type: feature
title: "Backup and restore file"
status: done
depends_on: []
files: [src/data/backup.js]
---

# Backup and restore file

## Why
Give the owner a plain copy of their data that works without the app or the cloud.

## What it does
- Exports every record on this device (including archived items) to one JSON file, unencrypted.
- Import has two modes: merge (adds missing records, updates only where the file is newer) and restore (the file replaces local records and is stamped now).
- Files from other apps, damaged sections or newer versions are rejected with a message.

## Rules it must keep
- Import never deletes anything.

## Out of scope for now
Unknown. The screen that uses this (`src/components/backup/`) was not read.
