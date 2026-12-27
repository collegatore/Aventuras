---
summary: >-
  Match lorebook twins exactly (same type; either name equal to the other's name or alias by
  `termKey`), not with `services/duplicates/`.
---

# Lorebook twins are matched exactly

## Context and Problem Statement

The entry picker marks an entry that the story, another chosen lorebook or its own lorebook already
has, and starts some of them unselected. What makes two entries twins?

## Considered Options

- No duplicate check
- The fuzzy matcher behind the Duplicates window
- An exact rule on type, names and aliases

## Decision Outcome

Chosen option: "An exact rule on type, names and aliases", because a match decides what is imported
without the user looking at it. The Duplicates window can afford a fuzzy, transitive matcher: it
only suggests groups for review. Here a false match would silently leave an entry out.

- Twins have the same type, and the name of either equals the other's name or one of its aliases. An
  item and a character called Ember are not twins.
- Two entries that share only an alias are not twins: titles and nicknames repeat between people.
- Twins inside one lorebook are marked but all start selected, since the author put them there. An
  entry with a twin in the story or in another lorebook's selection starts unselected.
- The interface calls a twin a "possible duplicate": a shared name does not prove the same entry.
- In a wizard, every lorebook with a possible duplicate says so on its card, also the one whose copy
  is kept and a card's own, since each side is where the user may settle it.
- The mark follows the current selections: it goes when the twin elsewhere is unselected.
- In a wizard, a card's lorebook that joins later unselects its twins in the others, and removing a
  lorebook selects the entries that only it kept out, so neither leaves two copies or none.
- Twins are pairs, not groups: A can match B and C while B and C do not match. The Compare screen
  therefore shows one entry beside each of its twins, with the reason each pair matches.
- "Use this one" picks one entry on that screen, and only the entries it matches there give way. A
  card's copy cannot, so an entry that matches one cannot be picked.
- When it replaces a story's entry, the story's copy is set to Disabled, and only once the picked
  entry is imported and not itself Disabled, so the story is never left without an active copy.
  Picking a Disabled entry is remembered, since its Context Inclusion can change before the import.
- "Not a duplicate" clears one pair, that copy and the compared entry, and no other: the copy still
  gives way to another entry it matches. Only the reader sets or releases it. While it is set, that
  entry cannot be picked. Setting it selects the compared entry once no other duplicate of it is in
  use, since being one was why it started unselected. Cancel discards it, and it is never stored
  with the story or the Vault.

### Consequences

- Good, because every mark can be explained by a name the user can see.
- Bad, because spelling variants ("Mara Venn", "Mara Ven") pass unmarked. The Duplicates window
  finds those after the import.
