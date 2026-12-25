import type { ImportedLorebookItem } from '#lib/components/wizard/wizardTypes.ts'
import type { PickedEntries } from '#lib/components/lorebook/LorebookEntryPicker.svelte'
import { LorebookImportExport } from '#lib/services/lorebookImportExport/index.ts'

const {
  buildTwinIndex,
  chosenEntries,
  disabledCount,
  initialSelection,
  isInUse,
  leftOut,
  lorebookModes,
  twinsOf,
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
  pairs: string[],
): ImportedLorebookItem[] {
  const index = buildTwinIndex(lorebookPlaces(items))
  let current = items
  for (const item of items) {
    if (item.id === id || item.source === 'card') continue
    // Rebuilt for each lorebook, so of several with the same twin only the first takes its place.
    const ctx = { places: lorebookPlaces(current), index, pairs }
    const freed = item.entries.flatMap((_, i) => {
      if (item.selected.includes(i)) return []
      const inUse = twinsOf(ctx, { place: item.id, index: i }).filter((twin) => isInUse(ctx, twin))
      return inUse.length > 0 && inUse.every((twin) => twin.place === id) ? [i] : []
    })
    if (freed.length === 0) continue
    const selected = [...item.selected, ...freed].sort((a, b) => a - b)
    current = current.map((other) => (other.id === item.id ? { ...other, selected } : other))
  }
  return current.filter((item) => item.id !== id)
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
  id: string,
  picked: PickedEntries,
): ImportedLorebookItem[] {
  return items.map((item) => ({
    ...item,
    selected: picked.selections[item.id] ?? item.selected,
    modes: item.id === id ? picked.modes : item.modes,
  }))
}

/** "50 of 57 entries · 5 disabled · 2 duplicates left out" for each item, by id. */
export function choiceSummaries(
  items: ImportedLorebookItem[],
  pairs: string[],
): Record<string, string> {
  const places = lorebookPlaces(items)
  const ctx = { places, index: buildTwinIndex(places), pairs }
  return Object.fromEntries(
    items.map((item) => {
      const total = item.entries.length
      if (item.source === 'card') return [item.id, `${total} ${total === 1 ? 'entry' : 'entries'}`]
      const disabled = disabledCount(item.modes, item.selected)
      const left = leftOut(ctx, item.id)
      const parts = [`${item.selected.length} of ${total} ${total === 1 ? 'entry' : 'entries'}`]
      if (disabled > 0) parts.push(`${disabled} disabled`)
      if (left > 0) parts.push(`${left} ${left === 1 ? 'duplicate' : 'duplicates'} left out`)
      return [item.id, parts.join(' · ')]
    }),
  )
}
