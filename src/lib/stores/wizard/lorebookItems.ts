import type { ImportedLorebookItem } from '#lib/components/wizard/wizardTypes.ts'
import type { PickedEntries } from '#lib/components/lorebook/LorebookEntryPicker.svelte'
import { LorebookImportExport } from '#lib/services/lorebookImportExport/index.ts'

const { buildTwinIndex, chosenEntries, disabledCount, initialSelection, leftOut, lorebookModes } =
  LorebookImportExport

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
