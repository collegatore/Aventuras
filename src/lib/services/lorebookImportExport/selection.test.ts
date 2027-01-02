import { describe, expect, it } from 'vitest'
import type { EntryInjectionMode, EntryType } from '#lib/types/index.ts'
import {
  buildTwinIndex,
  chosenEntries,
  disabledCount,
  duplicateState,
  entryFilterActive,
  flaggedCounts,
  initialSelection,
  isTwin,
  markOf,
  pairKey,
  pruneUsed,
  releaseStoryCopy,
  resolutionsWithout,
  setVisibleMode,
  storyCopiesToDisable,
  twinsOf,
  unmarkedTwinsOf,
  visibleEntries,
  visibleToggle,
  type EntryListQuery,
  type EntryPlace,
  type EntryRef,
  type PlaceEntry,
  type Resolutions,
  type TwinContext,
} from './selection'

function entry(name: string, type: EntryType = 'character', aliases: string[] = []): PlaceEntry {
  return { name, type, aliases, description: `About ${name}.`, keywords: [] }
}

function place(id: string, entries: PlaceEntry[], over: Partial<EntryPlace> = {}): EntryPlace {
  return {
    id,
    name: id,
    kind: 'lorebook',
    entries,
    selected: entries.map((_, i) => i),
    modes: entries.map((): EntryInjectionMode => 'keyword'),
    ...over,
  }
}

function story(entries: PlaceEntry[], modes?: EntryInjectionMode[]): EntryPlace {
  return place('story', entries, {
    name: 'this story',
    kind: 'story',
    selected: [],
    ...(modes && { modes }),
  })
}

function context(places: EntryPlace[], resolved: Resolutions = {}): TwinContext {
  return { places, index: buildTwinIndex(places), resolved }
}

const ref = (placeId: string, index = 0): EntryRef => ({ place: placeId, index })

describe('twins', () => {
  it('needs the same type', () => {
    expect(isTwin(entry('Ember'), entry('Ember', 'item'))).toBe(false)
  })

  it('ignores case and spaces', () => {
    expect(isTwin(entry('Mara Venn'), entry('  mara  VENN '))).toBe(true)
  })

  it('matches a name to an alias in both directions, never alias to alias', () => {
    const mara = entry('Mara Venn', 'character', ['Mara'])
    expect(isTwin(mara, entry(' mara '))).toBe(true)
    expect(isTwin(entry(' mara '), mara)).toBe(true)
    expect(isTwin(mara, entry('Mara Oske', 'character', ['Mara']))).toBe(false)
  })

  it('finds twins in every place, its own included, but never itself', () => {
    const ctx = context([
      place('a', [entry('Tobin'), entry('Mara'), entry('tobin')]),
      place('b', [entry('Tobin'), entry('Tobin', 'item')], { selected: [] }),
    ])
    expect(twinsOf(ctx, ref('a'))).toEqual([ref('a', 2), ref('b')])
  })

  it('lists a marked pair, but not among the unmarked twins', () => {
    const places = [place('a', [entry('Tobin')]), place('b', [entry('Tobin')])]
    const ctx = context(places, { [pairKey(ref('b'), ref('a'))]: 'accepted' })
    expect(twinsOf(ctx, ref('a'))).toEqual([ref('b')])
    expect(markOf(ctx, ref('a'), ref('b'))).toBe('accepted')
    expect(unmarkedTwinsOf(ctx, ref('a'))).toEqual([])
    expect(unmarkedTwinsOf(ctx, ref('b'))).toEqual([])
  })

  it("does not pair two entries of one card, but pairs each with another lorebook's", () => {
    const card = place('card', [entry('Tobin'), entry('Tobin')], { kind: 'card', selected: [] })
    expect(twinsOf(context([card]), ref('card'))).toEqual([])
    const ctx = context([card, place('a', [entry('Tobin')])])
    expect(twinsOf(ctx, ref('a'))).toEqual([ref('card', 0), ref('card', 1)])
  })

  it('drops the resolutions of a removed place only', () => {
    const kept = pairKey(ref('a'), ref('c'))
    const resolved: Resolutions = { [pairKey(ref('a'), ref('b'))]: 'used', [kept]: 'distinct' }
    expect(resolutionsWithout(resolved, 'b')).toEqual({ [kept]: 'distinct' })
  })
})

describe('initialSelection', () => {
  it('selects everything when nothing overlaps', () => {
    expect(initialSelection([entry('Mara'), entry('Tobin')], [story([entry('Ash')])])).toEqual([
      0, 1,
    ])
  })

  it('leaves out twins of the story and of another selection', () => {
    const incoming = [entry('Mara'), entry('Tobin'), entry('Ash')]
    const elsewhere = [story([entry('Mara')]), place('a', [entry('Tobin')])]
    expect(initialSelection(incoming, elsewhere)).toEqual([2])
  })

  it('keeps an entry whose twin elsewhere is unselected', () => {
    expect(
      initialSelection([entry('Tobin')], [place('a', [entry('Tobin')], { selected: [] })]),
    ).toEqual([0])
  })

  it('selects every twin inside one lorebook', () => {
    expect(initialSelection([entry('Tobin'), entry('Tobin')], [])).toEqual([0, 1])
  })
})

describe('duplicateState', () => {
  const key = pairKey(ref('a'), ref('b'))
  const two = (a: number[], b: number[], resolved?: Resolutions) =>
    context(
      [
        place('a', [entry('Tobin')], { selected: a }),
        place('b', [entry('Tobin')], { selected: b }),
      ],
      resolved,
    )

  it('flags both entries until the pair is resolved, one unselected or not', () => {
    for (const ctx of [two([0], [0]), two([0], [])]) {
      expect(duplicateState(ctx, ref('a'))).toBe('flagged')
      expect(duplicateState(ctx, ref('b'))).toBe('flagged')
    }
    expect(duplicateState(two([0], [], { [key]: 'used' }), ref('b'))).toBe('resolved')
    expect(duplicateState(two([0], [0], { [key]: 'accepted' }), ref('b'))).toBe('resolved')
  })

  it('resolves a pair while neither entry is in use', () => {
    expect(duplicateState(two([], []), ref('a'))).toBe('resolved')
    const disabled = context([
      place('a', [entry('Tobin')], { selected: [] }),
      story([entry('Tobin')], ['never']),
    ])
    expect(duplicateState(disabled, ref('a'))).toBe('resolved')
  })

  it('is null without twins, and flagged while one of several pairs is open', () => {
    const places = [
      place('a', [entry('Tobin'), entry('Mara')]),
      place('b', [entry('Tobin')]),
      place('c', [entry('Tobin')]),
    ]
    expect(duplicateState(context(places), ref('a', 1))).toBeNull()
    expect(duplicateState(context(places, { [key]: 'distinct' }), ref('a'))).toBe('flagged')
  })

  it('forgets a choice once both are in use again, but not a mark', () => {
    expect(pruneUsed(two([0], [], { [key]: 'used' }))).toEqual({ [key]: 'used' })
    expect(pruneUsed(two([0], [0], { [key]: 'used' }))).toEqual({})
    expect(pruneUsed(two([0], [0], { [key]: 'distinct' }))).toEqual({ [key]: 'distinct' })
  })

  it('counts a story copy as given way while the entry used over it is selected', () => {
    const pair = pairKey(ref('a'), ref('story'))
    const ctx = context([place('a', [entry('Tobin')]), story([entry('Tobin')])], { [pair]: 'used' })
    expect(pruneUsed(ctx, [{ ref: ref('a'), storyCopies: [0] }])).toEqual({ [pair]: 'used' })
    expect(pruneUsed(ctx)).toEqual({})
  })

  it('counts flagged entries, and those of them left out', () => {
    const ctx = context(
      [
        place('a', [entry('Tobin'), entry('Mara'), entry('Old')]),
        place('b', [entry('Tobin'), entry('Mara'), entry('Old'), entry('Ash')], { selected: [1] }),
      ],
      { [pairKey(ref('a', 2), ref('b', 2))]: 'used' },
    )
    expect(flaggedCounts(ctx, 'a')).toEqual({ flagged: 2, leftOut: 0 })
    expect(flaggedCounts(ctx, 'b')).toEqual({ flagged: 2, leftOut: 1 })
  })
})

describe('kept entries', () => {
  it('releases a story copy from one kept entry, leaving its other copies and other entries', () => {
    const kept = [
      { ref: ref('a', 0), storyCopies: [0, 1] },
      { ref: ref('a', 1), storyCopies: [0] },
    ]
    expect(releaseStoryCopy(kept, 0, ref('a', 0))).toEqual([
      { ref: ref('a', 0), storyCopies: [1] },
      { ref: ref('a', 1), storyCopies: [0] },
    ])
    expect(releaseStoryCopy(kept, 0, ref('a', 1))).toEqual([kept[0]])
  })

  it('disables the story copy only while the kept entry is selected and not Disabled', () => {
    const kept = [{ ref: ref('a'), storyCopies: [3] }]
    expect(storyCopiesToDisable(kept, [0], ['keyword'])).toEqual([3])
    expect(storyCopiesToDisable(kept, [], ['keyword'])).toEqual([])
    expect(storyCopiesToDisable(kept, [0], ['never'])).toEqual([])
  })
})

describe('selection and Context Inclusion', () => {
  const entries = [
    { injectionMode: 'always' as const },
    { injectionMode: 'keyword' as const },
    { injectionMode: 'never' as const },
  ]

  it('toggles only what is visible', () => {
    expect(visibleToggle([0, 3], [1, 2], true)).toEqual([0, 1, 2, 3])
    expect(visibleToggle([0, 1, 3], [1, 2], false)).toEqual([0, 3])
  })

  it('sets the mode of visible selected entries only, and restores the lorebook own', () => {
    const modes = setVisibleMode(['always', 'keyword', 'never'], entries, [0, 2], [0, 1], 'never')
    expect(modes).toEqual(['never', 'keyword', 'never'])
    expect(setVisibleMode(modes, entries, [0, 1, 2], [0, 1, 2], 'lorebook')).toEqual([
      'always',
      'keyword',
      'never',
    ])
  })

  it('counts selected entries that will be Disabled, the lorebook own included', () => {
    expect(disabledCount(['never', 'keyword', 'never'], [0, 1])).toBe(1)
  })

  it('narrows to the selected entries with their chosen mode', () => {
    expect(chosenEntries(entries, [1, 2], ['always', 'never', 'always'])).toEqual([
      { injectionMode: 'never' },
      { injectionMode: 'always' },
    ])
  })
})

describe('visibleEntries', () => {
  const entries = [
    entry('Tobin'),
    entry('Greywater', 'location'),
    entry('Ember', 'item'),
    entry('Ash'),
  ]
  const modes: EntryInjectionMode[] = ['never', 'never', 'never', 'keyword']
  const query = (over: Partial<EntryListQuery> = {}): EntryListQuery => ({
    search: '',
    filter: [],
    sort: 'lorebook',
    reversed: false,
    ...over,
  })
  const list = (over: Partial<EntryListQuery> = {}) =>
    visibleEntries(entries, modes, [0, 1], query(over), (index) => index === 0 || index === 2)

  it('shows everything by default', () => {
    expect(list()).toEqual([0, 1, 2, 3])
  })

  it('widens within a group and narrows across groups', () => {
    expect(list({ filter: ['character', 'location', 'never'] })).toEqual([0, 1])
  })

  it('narrows to duplicates of one type', () => {
    expect(list({ filter: ['item', 'duplicates'] })).toEqual([2])
  })

  it('narrows to selected or unselected entries, and to their duplicates', () => {
    expect(list({ filter: ['selected'] })).toEqual([0, 1])
    expect(list({ filter: ['unselected'] })).toEqual([2, 3])
    expect(list({ filter: ['unselected', 'duplicates'] })).toEqual([2])
  })

  it('treats a group with every option ticked as off', () => {
    const everyMode: EntryListQuery['filter'] = ['always', 'keyword', 'never']
    expect(list({ filter: everyMode })).toEqual([0, 1, 2, 3])
    expect(entryFilterActive(everyMode)).toBe(false)
    expect(entryFilterActive([])).toBe(false)
    expect(entryFilterActive([...everyMode, 'item'])).toBe(true)
    expect(entryFilterActive(['duplicates'])).toBe(true)
  })

  it('searches the description too, regardless of case', () => {
    expect(list({ search: 'about EMBER' })).toEqual([2])
  })

  it('sorts by name or type, and reverses', () => {
    expect(list({ sort: 'name' })).toEqual([3, 2, 1, 0])
    expect(list({ sort: 'type' })).toEqual([3, 0, 1, 2])
    expect(list({ reversed: true })).toEqual([3, 2, 1, 0])
  })
})
