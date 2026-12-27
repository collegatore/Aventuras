import { describe, expect, it } from 'vitest'
import type { EntryInjectionMode, EntryType } from '#lib/types/index.ts'
import {
  badgeFor,
  buildTwinIndex,
  chosenEntries,
  disabledCount,
  duplicateCount,
  entryFilterActive,
  initialSelection,
  isTwin,
  leftOut,
  pairKey,
  pairsWithout,
  releaseStoryCopy,
  setVisibleMode,
  storyCopiesToDisable,
  twinsOf,
  useThisOne,
  visibleEntries,
  visibleToggle,
  type EntryListQuery,
  type EntryPlace,
  type EntryRef,
  type PlaceEntry,
  type TwinContext,
  type UseThisOne,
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
    name: 'In story',
    kind: 'story',
    selected: [],
    ...(modes && { modes }),
  })
}

function context(places: EntryPlace[], pairs: string[] = []): TwinContext {
  return { places, index: buildTwinIndex(places), pairs }
}

const ref = (placeId: string, index = 0): EntryRef => ({ place: placeId, index })

function acted(result: UseThisOne) {
  if (result.blocked) throw new Error(`blocked: ${result.blocked}`)
  return result
}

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

  it('leaves out a pair marked as not a duplicate, in both directions', () => {
    const places = [place('a', [entry('Tobin')]), place('b', [entry('Tobin')])]
    const ctx = context(places, [pairKey(ref('b'), ref('a'))])
    expect(twinsOf(ctx, ref('a'))).toEqual([])
    expect(twinsOf(ctx, ref('b'))).toEqual([])
  })

  it('drops the pairs of a removed place only', () => {
    const kept = pairKey(ref('a'), ref('c'))
    expect(pairsWithout([pairKey(ref('a'), ref('b')), kept], 'b')).toEqual([kept])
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

describe('badgeFor and leftOut', () => {
  it('names the other lorebook while its copy is selected', () => {
    const first = place('Ashfall', [entry('Tobin')])
    const second = place('Salt Road', [entry('Tobin')], { selected: [] })
    expect(badgeFor(context([first, second]), ref('Salt Road'))).toBe('Ashfall')
    expect(badgeFor(context([first, second]), ref('Ashfall'))).toBeNull()

    const unselected = { ...first, selected: [] }
    expect(badgeFor(context([unselected, second]), ref('Salt Road'))).toBeNull()
  })

  it('reads "This book" for a selected twin in the same lorebook', () => {
    const ctx = context([place('a', [entry('Tobin'), entry('Tobin')])])
    expect(badgeFor(ctx, ref('a', 0))).toBe('This book')
    expect(badgeFor(ctx, ref('a', 1))).toBe('This book')
  })

  it('names a place elsewhere first and counts the other places', () => {
    const ctx = context([
      place('a', [entry('Tobin'), entry('Tobin')]),
      story([entry('Tobin'), entry('Tobin')]),
    ])
    expect(badgeFor(ctx, ref('a'))).toBe('In story +1')
  })

  it('counts a card as wholly selected', () => {
    const ctx = context([
      place('card', [entry('Tobin')], { kind: 'card', selected: [] }),
      place('a', [entry('Tobin')], { selected: [] }),
    ])
    expect(badgeFor(ctx, ref('a'))).toBe('card')
  })

  it('counts unselected entries with a twin in use, not other unselected ones', () => {
    const ctx = context([
      place('a', [entry('Tobin'), entry('Mara')]),
      place('b', [entry('Tobin'), entry('Mara'), entry('Ash')], { selected: [1] }),
    ])
    expect(leftOut(ctx, 'b')).toBe(1)
    expect(duplicateCount(ctx, 'a')).toBe(2)
    expect(duplicateCount(ctx, 'b')).toBe(2)
  })
})

describe('useThisOne', () => {
  it('keeps an incoming copy and marks the enabled story copy', () => {
    const ctx = context([
      place('a', [entry('Tobin'), entry('Tobin')], { selected: [1] }),
      story([entry('Tobin')]),
    ])
    const list = [ref('a', 0), ref('a', 1), ref('story')]
    const result = acted(useThisOne(ctx, ref('a', 0), list, []))
    expect(result.selections).toEqual({ a: [0] })
    expect(result.unselected).toBe(1)
    expect(result.disablesStoryCopy).toBe(true)
    expect(result.kept).toEqual([{ ref: ref('a', 0), storyCopies: [0] }])
  })

  it('keeps the story copy as it is and forgets an incoming one kept before', () => {
    const ctx = context([place('a', [entry('Tobin')]), story([entry('Tobin')])])
    const list = [ref('a'), ref('story')]
    const kept = [{ ref: ref('a'), storyCopies: [0] }]
    const result = acted(useThisOne(ctx, ref('story'), list, kept))
    expect(result.selections).toEqual({ a: [] })
    expect(result.disablesStoryCopy).toBe(false)
    expect(result.kept).toEqual([])
  })

  it('does not mark a story copy that is already Disabled', () => {
    const ctx = context([
      place('a', [entry('Tobin')], { selected: [] }),
      story([entry('Tobin')], ['never']),
    ])
    const result = acted(useThisOne(ctx, ref('a'), [ref('a'), ref('story')], []))
    expect(result.disablesStoryCopy).toBe(false)
    expect(result.kept).toEqual([])
  })

  it('unselects a twin in another lorebook', () => {
    const ctx = context([
      place('a', [entry('Mara'), entry('Tobin')]),
      place('b', [entry('Tobin')], { selected: [] }),
    ])
    const result = acted(useThisOne(ctx, ref('b'), [ref('b'), ref('a', 1)], []))
    expect(result.selections).toEqual({ a: [0], b: [0] })
  })

  it('drops the whole list, even entries that are not twins of the one kept', () => {
    const entries = [entry('Mara Venn', 'character', ['Mara']), entry('Mara'), entry('mara venn')]
    const ctx = context([place('a', entries)])
    expect(twinsOf(ctx, ref('a', 1))).toEqual([ref('a', 0)])
    const list = [ref('a', 0), ...twinsOf(ctx, ref('a', 0))]
    const result = acted(useThisOne(ctx, ref('a', 1), list, []))
    expect(result.selections).toEqual({ a: [1] })
    expect(result.unselected).toBe(2)
  })

  it('is blocked by another entry from a card, but can keep the card entry itself', () => {
    const ctx = context([
      place('card', [entry('Tobin')], { kind: 'card', selected: [] }),
      place('a', [entry('Tobin')]),
    ])
    const list = [ref('a'), ref('card')]
    expect(useThisOne(ctx, ref('a'), list, [])).toEqual({ blocked: 'card' })
    expect(acted(useThisOne(ctx, ref('card'), list, [])).selections).toEqual({ a: [] })
  })

  it('is blocked when nothing would change', () => {
    const list = [ref('a'), ref('story')]
    const disabledCopy = context([place('a', [entry('Tobin')]), story([entry('Tobin')], ['never'])])
    expect(useThisOne(disabledCopy, ref('a'), list, [])).toEqual({ blocked: 'unchanged' })

    const enabledCopy = context([place('a', [entry('Tobin')]), story([entry('Tobin')])])
    const kept = [{ ref: ref('a'), storyCopies: [0] }]
    expect(useThisOne(enabledCopy, ref('a'), list, kept)).toEqual({ blocked: 'unchanged' })
  })

  it('releases a story copy that an entry outside the list was kept over', () => {
    const ctx = context([
      place('a', [entry('Tobin'), entry('Captain')], { selected: [0] }),
      story([entry('Captain Tobin', 'character', ['Tobin', 'Captain'])]),
    ])
    const list = [ref('a', 1), ...twinsOf(ctx, ref('a', 1))]
    expect(list).toEqual([ref('a', 1), ref('story')])
    const kept = [{ ref: ref('a', 0), storyCopies: [0] }]
    const result = acted(useThisOne(ctx, ref('story'), list, kept))
    expect(result).toMatchObject({ unselected: 0, releasesStoryCopy: true, kept: [] })
    expect(useThisOne(ctx, ref('story'), list, result.kept)).toEqual({ blocked: 'unchanged' })
  })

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
