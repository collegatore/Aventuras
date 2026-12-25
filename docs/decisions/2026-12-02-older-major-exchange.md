---
summary: >-
  Accept an older-major exchange document while it validates; into a story, an older-major lorebook
  imports whole and points to the Vault.
---

# Older-major exchange documents are accepted with a warning

## Context and Problem Statement

An exchange document states the format version it was written in. A newer major is rejected. What
should happen to a file that a major change left behind?

## Considered Options

- Accept it silently
- Reject it
- Accept it, and warn where it would go straight into a story

## Decision Outcome

Chosen option: "Accept it, and warn where it would go straight into a story", because a file that
still validates is worth keeping, but nobody has checked that its fields still mean the same.

- A document that no longer validates is rejected and never reinterpreted.
- A lorebook imported into an open story imports whole, without the entry picker, and the modal
  recommends importing it into the Vault and reviewing it there first.
- The warning promises a place to review, never a conversion: the Vault does not repair the file.
- The Vault import and the other kinds of document are unchanged.

### Consequences

- Good, because users keep the files they exported before a major change.
- Bad, because a field that changed its meaning without failing validation goes in unnoticed unless
  the user reviews it.
