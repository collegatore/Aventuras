---
summary: >-
  Declare a list filter exclusive to count each option or overlapping to count none; open filter and
  sort as menus at every width.
---

# List filters are exclusive or overlapping, and open as menus

## Context and Problem Statement

Several lists need search, a filter and a sort. Sync's own version opened a popover on desktop and a
sheet on a phone, with a count beside each status. The entry picker needs the same tools for filters
whose groups overlap. What should the shared version look like?

## Considered Options

- Sync's popover on desktop and sheet on a phone
- The Navigation panel's dropdown menu, described by the caller as data
- A dropdown menu whose contents the caller passes as a snippet

## Decision Outcome

Chosen option: "The Navigation panel's dropdown menu, described by the caller as data", because one
menu then looks and behaves the same everywhere, and its type can say where a count is allowed.

- An `exclusive` filter is one group in which every row falls under exactly one option, so each
  option shows its count.
- An `overlapping` filter has several groups that a row can match at once. A count beside an option
  would ignore the ticks in the other groups, or change with every tick, so the type has no field
  for one.
- Ticks within a group widen the list, and separate groups narrow it.
- A menu stays open while its options are ticked.
- While a filter is on, "Showing N of M · Clear filters" stands above the list. It explains why an
  action on the visible rows touched only some.
- There is no sheet on a phone. Over a modal it was a third stacked layer, and the app's other menus
  are dropdowns.

### Consequences

- Good, because a new list gets the tools by describing its options.
- Bad, because a menu that needs anything other than options, presets and a sort does not fit.
