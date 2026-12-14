---
id: move-undo-redo
type: feature
title: "Undo and redo for moved items"
status: done
depends_on: []
files: [src/hooks/useMoveHistory.js, src/hooks/useUndoMoveShortcut.js]
---

# Undo and redo for moved items

## Why
A mistaken drag should be easy to take back.

## What it does
- Undo and redo buttons beside the date controls, plus Ctrl/Cmd+Z and Ctrl+Shift+Z or Ctrl+Y.
- After a step the view goes to the affected item's day (or week) and flashes the item.
- A multi-item drag counts as one step; a new move clears the redo list.

## Rules it must keep
- Shortcuts do nothing while typing or with a dialog open, and only the left pane of a split view responds.
- Up to 20 steps are remembered, in memory only, so a reload clears them (from the store code written for this feature).

## Out of scope for now
Undoing anything other than moves.
