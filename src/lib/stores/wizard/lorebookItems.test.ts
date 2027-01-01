import { describe, expect, it, vi } from 'vitest'
import type { ImportedLorebookItem } from '#lib/components/wizard/wizardTypes.ts'
import { LorebookImportExport } from '#lib/services/lorebookImportExport/index.ts'
import {
  addCardLorebook,
  choiceSummaries,
  removeLorebookItem,
  startingChoice,
} from './lorebookItems'

// Reaches the AI services, which need the Svelte runtime.
vi.mock('#lib/services/lorebookImportExport/classify/classify.ts', () => ({
  classifyEntries: vi.fn(),
}))

function add(
  items: ImportedLorebookItem[],
  id: string,
  names: string[],
  source: ImportedLorebookItem['source'] = 'vault',
): ImportedLorebookItem[] {
  const entries = names.map((name) => ({
    name,
    type: 'character' as const,
    description: '',
    keywords: [],
    aliases: [],
    injectionMode: 'keyword' as const,
    priority: 100,
  }))
  const metadata = {
    format: 'aventura' as const,
    totalEntries: entries.length,
    importedEntries: entries.length,
    skippedEntries: 0,
  }
  const item: ImportedLorebookItem = {
    id,
    name: id,
    filename: id,
    ...startingChoice(source, entries, items),
    result: { success: true, entries, errors: [], warnings: [], metadata },
    entries,
    expanded: false,
  }
  return source === 'card' ? addCardLorebook(items, item) : [...items, item]
}

const selections = (items: ImportedLorebookItem[]) =>
  Object.fromEntries(items.map((item) => [item.id, item.selected]))

describe('removeLorebookItem', () => {
  it('selects what only the removed lorebook kept out', () => {
    const items = add(add([], 'a', ['Tobin']), 'b', ['Mara', 'Tobin'])
    expect(selections(items)).toEqual({ a: [0], b: [0] })
    expect(selections(removeLorebookItem(items, 'a', []))).toEqual({ b: [0, 1] })
  })

  it('selects one copy when several lorebooks have it', () => {
    const items = add(add(add([], 'a', ['Tobin']), 'b', ['Tobin']), 'c', ['Tobin'])
    expect(selections(removeLorebookItem(items, 'a', []))).toEqual({ b: [0], c: [] })
  })

  it('leaves out an entry another lorebook still has', () => {
    const items = add(add(add([], 'a', ['Tobin']), 'card', ['Tobin'], 'card'), 'b', ['Tobin'])
    expect(selections(removeLorebookItem(items, 'a', []))).toEqual({ card: [0], b: [] })
  })

  it('leaves what the user unselected, a pair marked "Not a duplicate" included', () => {
    const items = add(add([], 'a', ['Tobin']), 'b', ['Mara', 'Tobin']).map((item) =>
      item.id === 'b' ? { ...item, selected: [] } : item,
    )
    expect(selections(removeLorebookItem(items, 'a', []))).toEqual({ b: [1] })
    const pair = LorebookImportExport.pairKey({ place: 'a', index: 0 }, { place: 'b', index: 1 })
    expect(selections(removeLorebookItem(items, 'a', [pair]))).toEqual({ b: [] })
  })
})

describe('addCardLorebook', () => {
  it('unselects twins chosen before the card, and gives them back when it goes', () => {
    const items = add(add([], 'a', ['Mara', 'Tobin']), 'card', ['Tobin'], 'card')
    expect(selections(items)).toEqual({ a: [0], card: [0] })
    expect(choiceSummaries(items, [])).toEqual({
      a: {
        count: '1 of 2 entries',
        disabled: null,
        duplicates: '1 possible duplicate, 1 left out',
      },
      card: {
        count: '1 entry',
        disabled: null,
        duplicates: '1 possible duplicate',
      },
    })
    expect(selections(removeLorebookItem(items, 'card', []))).toEqual({ a: [0, 1] })
  })
})

describe('choiceSummaries', () => {
  it('counts "x of y" only when an entry is unselected', () => {
    const [item] = add([], 'a', ['Mara', 'Tobin'])
    const summary = (change: Partial<ImportedLorebookItem>) =>
      choiceSummaries([{ ...item, ...change }], []).a
    expect(summary({})).toEqual({ count: '2 entries', disabled: null, duplicates: null })
    expect(summary({ selected: [0] })).toMatchObject({ count: '1 of 2 entries', duplicates: null })
    expect(summary({ modes: ['never', 'keyword'] })).toMatchObject({
      count: '2 entries',
      disabled: '1 disabled',
    })
  })
})
