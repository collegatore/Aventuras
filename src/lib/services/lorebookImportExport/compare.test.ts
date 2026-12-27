import { describe, expect, it } from 'vitest'
import type { EntryInjectionMode } from '#lib/types/index.ts'
import {
  compare,
  compareList,
  matchReason,
  openComparison,
  toggleDistinct,
  toggleUse,
  type CompareDraft,
} from './compare'
import {
  buildTwinIndex,
  pairKey,
  storyCopiesToDisable,
  type EntryPlace,
  type EntryRef,
  type KeptEntry,
  type TwinContext,
} from './selection'

type Kind = EntryPlace['kind']

function place(
  id: string,
  names: string[],
  selected: number[] = [],
  kind: Kind = 'lorebook',
  modes: EntryInjectionMode[] = names.map(() => 'keyword'),
): EntryPlace {
  // "Name/alias/alias"
  const entries = names.map((text) => {
    const [name, ...aliases] = text.split('/')
    return { name, type: 'character' as const, aliases, description: '', keywords: [] }
  })
  return { id, name: id, kind, entries, selected, modes }
}
const story = (names: string[], modes?: EntryInjectionMode[]) =>
  place('story', names, [], 'story', modes)
const context = (places: EntryPlace[], pairs: string[] = []): TwinContext => ({
  places,
  index: buildTwinIndex(places),
  pairs,
})
const ref = (id: string, index = 0): EntryRef => ({ place: id, index })
const use = (target: EntryRef | null, distinct: string[] = []): CompareDraft => ({
  use: target,
  distinct,
})
const outcomes = (ctx: TwinContext, row: EntryRef, draft: CompareDraft, kept: KeptEntry[] = []) =>
  compare(ctx, row, draft, kept).lines.map((line) => line.outcome)

describe('openComparison', () => {
  it('chooses the one copy in use, and opens with nothing to apply', () => {
    const ctx = context([place('a', ['Tobin']), story(['Tobin'])])
    const draft = openComparison(ctx, ref('a'), [])
    expect(draft).toEqual(use(ref('story')))
    expect(compare(ctx, ref('a'), draft, [])).toMatchObject({ changed: false, inUse: 1 })
  })

  it('chooses none while several are in use, and then changes nothing', () => {
    const ctx = context([place('a', ['Tobin', 'Tobin'], [0, 1])])
    const draft = openComparison(ctx, ref('a'), [])
    expect(draft.use).toBeNull()
    expect(compare(ctx, ref('a'), draft, [])).toMatchObject({
      changed: false,
      inUse: 2,
      selections: {},
    })
  })

  it('reads an earlier choice back, the story copy no longer in use', () => {
    const ctx = context([place('a', ['Tobin'], [0]), story(['Tobin'])])
    const kept = [{ ref: ref('a'), storyCopies: [0] }]
    const draft = openComparison(ctx, ref('a'), kept)
    expect(draft).toEqual(use(ref('a')))
    expect(compare(ctx, ref('a'), draft, kept).changed).toBe(false)
  })

  it('lists copies marked before, so that the mark can be released', () => {
    const key = pairKey(ref('a'), ref('story'))
    const ctx = context([place('a', ['Tobin']), story(['Tobin'])], [key])
    expect(compareList(ctx, ref('a'))).toEqual([ref('a'), ref('story')])
    const draft = openComparison(ctx, ref('a'), [])
    expect(draft).toEqual(use(null, [key]))
    const released = compare(ctx, ref('a'), toggleDistinct(draft, ref('a'), ref('story')), [])
    expect(released).toMatchObject({ changed: true, pairs: [] })
  })
})

describe('the selectors', () => {
  it('keeps one "Use this one" and turns it off when pressed again', () => {
    const draft = toggleUse(use(ref('a')), ref('b'))
    expect(draft.use).toEqual(ref('b'))
    expect(toggleUse(draft, ref('b')).use).toBeNull()
  })

  it('changes a mark only when it is pressed itself', () => {
    const marked = toggleDistinct(use(ref('b')), ref('a'), ref('b'))
    expect(marked).toEqual(use(null, [pairKey(ref('a'), ref('b'))]))
    expect(toggleUse(marked, ref('a')).distinct).toEqual(marked.distinct)
    expect(toggleDistinct(marked, ref('a'), ref('b'))).toEqual(use(null))
  })

  it('does not let a marked copy be used', () => {
    const ctx = context([place('a', ['Tobin'], [0]), place('b', ['Tobin'])])
    const draft = use(ref('b'), [pairKey(ref('a'), ref('b'))])
    const result = compare(ctx, ref('a'), draft, [])
    expect(result.lines[1]).toMatchObject({ blocked: 'distinct', used: false })
    expect(result.selections).toEqual({})
  })
})

describe('compare', () => {
  it('uses an incoming entry and disables the story copy on import', () => {
    const ctx = context([place('a', ['Tobin', 'Tobin'], [1]), story(['Tobin'])])
    const result = compare(ctx, ref('a'), use(ref('a')), [])
    expect(result.lines.map((line) => line.outcome)).toEqual([
      'Will be selected',
      'Will be unselected',
      'Will be set to Disabled when you import',
    ])
    expect(result.selections).toEqual({ a: [0] })
    expect(result.kept).toEqual([{ ref: ref('a'), storyCopies: [0] }])
  })

  it('leaves a story copy that is Disabled alone', () => {
    const disabledCopy = context([place('a', ['Tobin']), story(['Tobin'], ['never'])])
    expect(outcomes(disabledCopy, ref('a'), use(ref('a')))).toEqual([
      'Will be selected',
      'Stays Disabled',
    ])
  })

  it('disables the story copy only once a Disabled entry used is made active', () => {
    const at = (mode: EntryInjectionMode) =>
      context([place('a', ['Tobin'], [0], 'lorebook', [mode]), story(['Tobin'])])
    const result = compare(at('never'), ref('a'), use(ref('a')), [])
    expect(result.changed).toBe(true)
    expect(result.lines.map((line) => line.outcome)).toEqual([
      'Stays selected',
      'Stays Automatic while the entry in use is Disabled',
    ])
    expect(storyCopiesToDisable(result.kept, [0], ['never'])).toEqual([])
    expect(storyCopiesToDisable(result.kept, [0], ['keyword'])).toEqual([0])
    const again = compare(at('never'), ref('a'), use(ref('a')), result.kept)
    expect(again.changed).toBe(false)
  })

  it('replaces a marked copy that the other entry used does match', () => {
    const ctx = context([place('a', ['Tobin', 'Tobin']), story(['Tobin'])])
    const draft = use(ref('a', 1), [pairKey(ref('a'), ref('story'))])
    const result = compare(ctx, ref('a'), draft, [])
    expect(result.lines[2]).toMatchObject({
      distinct: true,
      outcome: 'Will be set to Disabled when you import',
    })
    expect(result.kept).toEqual([{ ref: ref('a', 1), storyCopies: [0] }])
  })

  it("cannot use an entry over a card's copy marked for another pair", () => {
    const ctx = context([place('a', ['Tobin', 'Tobin']), place('card', ['Tobin'], [], 'card')])
    const draft = use(ref('a', 1), [pairKey(ref('a'), ref('card'))])
    expect(compare(ctx, ref('a'), draft, []).lines[1]).toMatchObject({
      blocked: 'card',
      used: false,
    })
  })

  it('opens with nothing to apply when a marked copy matches the one in use', () => {
    const ctx = context(
      [place('a', ['Tobin', 'Tobin'], [1]), story(['Tobin'])],
      [pairKey(ref('a'), ref('story'))],
    )
    const draft = openComparison(ctx, ref('a'), [])
    expect(draft.use).toBeNull()
    expect(compare(ctx, ref('a'), draft, []).changed).toBe(false)
  })

  it('uses the story copy again after an incoming one was chosen', () => {
    const ctx = context([place('a', ['Tobin'], [0]), story(['Tobin'])])
    const kept = [{ ref: ref('a'), storyCopies: [0] }]
    const result = compare(ctx, ref('a'), use(ref('story')), kept)
    expect(result.lines.map((line) => line.outcome)).toEqual([
      'Will be unselected',
      'Will no longer be set to Disabled',
    ])
    expect(result.kept).toEqual([])
  })

  it('releases a story copy that an entry outside the list was chosen over', () => {
    const ctx = context([
      place('a', ['Tobin', 'Captain'], [0]),
      story(['Captain Tobin/Tobin/Captain']),
    ])
    const kept = [{ ref: ref('a', 0), storyCopies: [0] }]
    const result = compare(ctx, ref('a', 1), use(ref('story')), kept)
    expect(result).toMatchObject({ changed: true, selections: {}, kept: [] })
  })

  it('leaves a copy that does not match the one used', () => {
    const ctx = context([
      place('a', ['Captain/Tobin/Mara'], [0]),
      place('b', ['Tobin', 'Mara'], [0, 1]),
    ])
    expect(outcomes(ctx, ref('a'), use(ref('b', 0)))).toEqual([
      'Will be unselected',
      'Stays selected',
      'Stays selected',
    ])
  })

  it('keeps both when the other is marked and this entry is used', () => {
    const ctx = context([place('a', ['Tobin']), story(['Tobin'])])
    const draft = use(ref('a'), [pairKey(ref('a'), ref('story'))])
    expect(compare(ctx, ref('a'), draft, [])).toMatchObject({
      inUse: 2,
      selections: { a: [0] },
      kept: [],
    })
  })

  it('marking the story copy cancels the choice that would disable it', () => {
    const ctx = context([place('a', ['Tobin'], [0]), story(['Tobin'])])
    const kept = [{ ref: ref('a'), storyCopies: [0] }]
    const draft = toggleDistinct(openComparison(ctx, ref('a'), kept), ref('a'), ref('story'))
    expect(outcomes(ctx, ref('a'), draft, kept)).toEqual([
      'Stays selected',
      'Will no longer be set to Disabled',
    ])
  })

  it('selects this entry when its last duplicate in use is marked', () => {
    const ctx = context([place('a', ['Tobin']), place('b', ['Tobin'], [0]), story(['Tobin'])])
    const open = openComparison(ctx, ref('a'), [])
    const one = toggleDistinct(open, ref('a'), ref('story'))
    expect(outcomes(ctx, ref('a'), one)[0]).toBe('Stays unselected')
    const both = toggleDistinct(one, ref('a'), ref('b'))
    expect(outcomes(ctx, ref('a'), both)).toEqual([
      'Will be selected',
      'Stays selected',
      'Stays Automatic',
    ])
    expect(compare(ctx, ref('a'), both, []).selections).toEqual({ a: [0] })
    const released = toggleDistinct(both, ref('a'), ref('b'))
    expect(outcomes(ctx, ref('a'), released)[0]).toBe('Stays unselected')
  })

  it('does not select this entry for a mark from before', () => {
    const ctx = context(
      [place('a', ['Tobin']), story(['Tobin'])],
      [pairKey(ref('a'), ref('story'))],
    )
    const draft = openComparison(ctx, ref('a'), [])
    expect(compare(ctx, ref('a'), draft, [])).toMatchObject({ changed: false, selections: {} })
  })

  it('does not select this entry over another one picked', () => {
    const ctx = context([place('a', ['Tobin']), place('b', ['Tobin']), story(['Tobin'])])
    const draft = use(ref('b'), [pairKey(ref('a'), ref('story'))])
    expect(outcomes(ctx, ref('a'), draft).slice(0, 2)).toEqual([
      'Stays unselected',
      'Will be selected',
    ])
  })

  it("cannot drop a card's copy unless it is marked", () => {
    const ctx = context([place('a', ['Tobin']), place('card', ['Tobin'], [], 'card')])
    const draft = openComparison(ctx, ref('a'), [])
    expect(draft.use).toEqual(ref('card'))
    const blocked = compare(ctx, ref('a'), use(ref('a')), [])
    expect(blocked.lines[0]).toMatchObject({ blocked: 'card', used: false })
    const marked = toggleUse(toggleDistinct(draft, ref('a'), ref('card')), ref('a'))
    expect(outcomes(ctx, ref('a'), marked)).toEqual(['Will be selected', 'Always imported'])
  })

  it('says why two entries match', () => {
    const ctx = context([
      place('a', ['Tobin/Ferryman']),
      place('b', ['tobin', 'Old T/Tobin', 'Ferryman']),
    ])
    expect([0, 1, 2].map((i) => matchReason(ctx, ref('a'), ref('b', i)))).toEqual([
      'Same name',
      'Its alias "Tobin" is this entry\'s name',
      "Its name is this entry's alias",
    ])
  })
})
