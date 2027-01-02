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
- Each pair of twins is resolved on its own, and an entry is flagged in amber while any pair of it
  is not. In a wizard, every lorebook with a flagged entry says so on its card, also the one whose
  copy is kept and a card's own, since each side is where the user may settle it.
- Selecting or unselecting one of the two in the list resolves nothing: the Compare screen does,
  where the user sees every entry the choice affects. Leaving both unused also resolves the pair,
  since nothing is then imported twice.
- No action resolves several entries at once. It would settle pairs nobody has looked at.
- Two entries of one card are not flagged: both are always imported, and nothing could resolve them.
- In a wizard, a card's lorebook that joins later unselects its twins in the others, and removing a
  lorebook selects the entries that only it kept out, so neither leaves two copies or none.
- Twins are pairs, not groups: A can match B and C while B and C do not match. The Compare screen
  therefore shows one entry beside each of its twins, with the reason each pair matches.
- "Use this one" picks one entry on that screen, and only the entries it matches there give way. A
  card's copy cannot, so an entry that matches one cannot be picked. It resolves the pairs on the
  screen, also when it only confirms the copy already in use, until both copies of a pair are in use
  again. That end is recorded, not derived, so unselecting one copy later does not restore it.
- When it replaces a story's entry, the story's copy is set to Disabled, and only once the picked
  entry is imported and not itself Disabled, so the story is never left without an active copy.
  Picking a Disabled entry is remembered, since its Context Inclusion can change before the import.
- "Not a duplicate" and "Accepted" each keep both copies of one pair, that copy and the compared
  entry, and no other: the copy still gives way to another entry it matches. They act alike but
  answer different questions, a false alarm and real duplicates the user will manage, such as two
  versions of a person swapped by hand, so they are not merged into one button.
- Only the user sets or releases a mark. While one is set, that entry cannot be picked. Setting it
  selects whichever of the two is not in use, once no other unmarked duplicate of that one is, since
  being a duplicate was why it started unselected. It never enables a story's Disabled entry.
- Cancel discards every resolution, and none is stored with the story or the Vault.

### Consequences

- Good, because every mark can be explained by a name the user can see.
- Bad, because spelling variants ("Mara Venn", "Mara Ven") pass unmarked. The Duplicates window
  finds those after the import.
