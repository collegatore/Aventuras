import type { ImportedLorebookItem } from '#lib/components/wizard/wizardTypes.ts'
import type { PickedEntries } from '#lib/components/lorebook/LorebookEntryPicker.svelte'
import { LorebookImportExport } from '#lib/services/lorebookImportExport/index.ts'

const {
  buildTwinIndex,
  chosenEntries,
  disabledCount,
  flaggedCounts,
  initialSelection,
  isInUse,
  lorebookModes,
  pruneUsed,
  resolutionsWithout,
  unmarkedTwinsOf,
} = LorebookImportExport

export function lorebookPlaces(items: ImportedLorebookItem[]): LorebookImportExport.EntryPlace[] {
  return items.map((item) => ({
    id: item.id,
    name: item.name,
    kind: item.source === 'card' ? 'card' : 'lorebook',
    entries: item.entries,
    selected: item.selected,
    modes: item.modes,
  }))
}

/** What a lorebook starts with when it joins `items`; a card's entries are always imported. */
export function startingChoice(
  source: ImportedLorebookItem['source'],
  entries: ImportedLorebookItem['entries'],
  items: ImportedLorebookItem[],
): Pick<ImportedLorebookItem, 'source' | 'selected' | 'modes'> {
  return {
    source,
    selected:
      source === 'card'
        ? entries.map((_, i) => i)
        : initialSelection(entries, lorebookPlaces(items)),
    modes: lorebookModes(entries),
  }
}

/** Adds a card's lorebook, whose entries are always imported, so twins chosen before it give way. */
export function addCardLorebook(
  items: ImportedLorebookItem[],
  card: ImportedLorebookItem,
): ImportedLorebookItem[] {
  const places = lorebookPlaces([card])
  return [
    ...items.map((item) => {
      if (item.source === 'card') return item
      const free = new Set(initialSelection(item.entries, places))
      return { ...item, selected: item.selected.filter((i) => free.has(i)) }
    }),
    card,
  ]
}

/** Removes a lorebook, and selects the entries it alone kept out as duplicates. */
export function removeLorebookItem(
  items: ImportedLorebookItem[],
  id: string,
  resolved: LorebookImportExport.Resolutions,
): ImportedLorebookItem[] {
  const index = buildTwinIndex(lorebookPlaces(items))
  let current = items
  for (const item of items) {
    if (item.id === id || item.source === 'card') continue
    // Rebuilt for each lorebook, so of several with the same twin only the first takes its place.
    const ctx = { places: lorebookPlaces(current), index, resolved }
    const freed = item.entries.flatMap((_, i) => {
      if (item.selected.includes(i)) return []
      const inUse = unmarkedTwinsOf(ctx, { place: item.id, index: i }).filter((twin) =>
        isInUse(ctx, twin),
      )
      return inUse.length > 0 && inUse.every((twin) => twin.place === id) ? [i] : []
    })
    if (freed.length === 0) continue
    const selected = [...item.selected, ...freed].sort((a, b) => a - b)
    current = current.map((other) => (other.id === item.id ? { ...other, selected } : other))
  }
  return current.filter((item) => item.id !== id)
}

/** What `removeLorebookItem` leaves settled among `remaining`, which can hold both copies again. */
export function remainingResolutions(
  remaining: ImportedLorebookItem[],
  removedId: string,
  resolved: LorebookImportExport.Resolutions,
): LorebookImportExport.Resolutions {
  const places = lorebookPlaces(remaining)
  const ctx = {
    places,
    index: buildTwinIndex(places),
    resolved: resolutionsWithout(resolved, removedId),
  }
  return pruneUsed(ctx)
}

export function selectedEntries(items: ImportedLorebookItem[]): ImportedLorebookItem['entries'] {
  return items.flatMap((item) => chosenEntries(item.entries, item.selected, item.modes))
}

/** Disabled means "not in AI context" here as in the story, so generation does not get those. */
export function contextEntries(
  entries: ImportedLorebookItem['entries'],
): ImportedLorebookItem['entries'] {
  return entries.filter((entry) => entry.injectionMode !== 'never')
}

export function applyPicked(
  items: ImportedLorebookItem[],
  picked: PickedEntries,
): ImportedLorebookItem[] {
  return items.map((item) => ({
    ...item,
    selected: picked.selections[item.id] ?? item.selected,
    modes: picked.modes[item.id] ?? item.modes,
  }))
}

export interface ChoiceSummary {
  /** "50 of 57 entries", or "57 entries" when all are selected. */
  count: string
  /** "5 disabled" */
  disabled: string | null
  /** "2 possible duplicates, 1 left out": the unresolved ones, whichever copy is kept. */
  duplicates: string | null
}

export function choiceSummaries(
  items: ImportedLorebookItem[],
  resolved: LorebookImportExport.Resolutions,
): Record<string, ChoiceSummary> {
  const places = lorebookPlaces(items)
  const ctx = { places, index: buildTwinIndex(places), resolved }
  return Object.fromEntries(
    items.map((item) => {
      const total = `${item.entries.length} ${item.entries.length === 1 ? 'entry' : 'entries'}`
      const isCard = item.source === 'card'
      const disabled = isCard ? 0 : disabledCount(item.modes, item.selected)
      const isPartial = !isCard && item.selected.length < item.entries.length
      const count = isPartial ? `${item.selected.length} of ${total}` : total
      const { flagged: found, leftOut: left } = flaggedCounts(ctx, item.id)
      const duplicates = `${found} possible ${found === 1 ? 'duplicate' : 'duplicates'}`
      return [
        item.id,
        {
          count,
          disabled: disabled > 0 ? `${disabled} disabled` : null,
          duplicates:
            found === 0 ? null : left > 0 ? `${duplicates}, ${left} left out` : duplicates,
        },
      ]
    }),
  )
}
