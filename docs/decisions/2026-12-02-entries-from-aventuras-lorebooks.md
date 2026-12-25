---
summary: >-
  Offer entry selection only for Aventuras lorebooks; other formats and the SillyTavern card import
  whole.
---

# Entries are chosen only from Aventuras lorebooks

## Context and Problem Statement

A lorebook can reach a story from the Vault, a cloned story, a file or a SillyTavern card. Users
want to choose which of its entries go in. Which of these sources should offer that choice?

## Considered Options

- Import every entry from every source
- Offer the entry picker for every format
- Offer the entry picker for Aventuras lorebooks only

## Decision Outcome

Chosen option: "Offer the entry picker for Aventuras lorebooks only", because their entries already
have the type, names and Context Inclusion the picker shows and compares. An external format gets
these only from an import into the Vault, where the result can also be reviewed and corrected.

- An Aventuras lorebook is one from the Vault, from a cloned story, or from an exchange file of the
  app's major version.
- A SillyTavern lorebook file imported into a story keeps its preview and classification, and
  imports whole. To choose from it, import it into the Vault first.
- The lorebook inside a SillyTavern card is left as it was for lack of requirements, not by design:
  nobody has said what users expect from it. A proposal that does can change it.
- Unselected entries and entries set to Disabled stay out of the wizards' setting and opening
  generation. Disabled means "not in AI context" there as it does in the story.

### Consequences

- Good, because the picker has one kind of entry to handle and never waits for classification.
- Bad, because choosing from an external lorebook takes a detour through the Vault.
