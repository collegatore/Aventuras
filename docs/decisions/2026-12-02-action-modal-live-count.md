---
summary: >-
  Give an action modal's header at most a one-line live count under the title, and show full text as
  an in-modal overlay, not a stacked dialog.
---

# An action modal's header may hold a live count

## Context and Problem Statement

A modal that selects from a long list has to show how much is selected while the list scrolls. The
buttons are not pinned on a phone, and only the header is. The same modals also show long text in
full. Where do the count and the text go?

## Considered Options

- The count in the description, which scrolls away
- The count above the buttons
- The count in a subtitle under the title
- Full text in a dialog stacked over the modal
- Full text in an overlay inside the modal
- The subtitle for the count, with the overlay for full text

## Decision Outcome

Chosen option: "The subtitle for the count, with the overlay for full text", because the header is
the only part that stays in view at every width, and reading is a detour inside the modal rather
than a question of its own.

- The subtitle is one line that counts what the body selects, updated live. It is never prose: a
  sentence belongs in the description.
- The overlay covers the whole modal, header and buttons included, under a Back button. One that
  asks for a choice has a title and its own Cancel and action instead of Back, in the modal's button
  row, so they sit where the modal's do.
- Escape, Android's back press and a click outside close the overlay first, not the modal.
- The focus moves to Back when the overlay opens, and returns to the control that opened it.

### Consequences

- Good, because the count is visible anywhere in a list of hundreds.
- Bad, because the header takes a second line from the body on a phone.
