import { describe, expect, it } from 'vitest'
import type { EntryInjectionMode } from '#lib/types/index.ts'
import {
  compare,
  compareList,
  matchReason,
  openComparison,
  setMode,
  toggleMark,
  toggleUse,
  type CompareDraft,
  type Comparison,
} from './compare'
import {
  buildTwinIndex,
  duplicateState,
  isResolved,
  pairKey,
  storyCopiesToDisable,
  type EntryPlace,
  type EntryRef,
  type KeptEntry,
  type Resolutions,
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
const context = (places: EntryPlace[], resolved: Resolutions = {}): TwinContext => ({
  places,
  index: buildTwinIndex(places),
  resolved,
})
const after = (ctx: TwinContext, result: Comparison): TwinContext => ({
  ...ctx,
  resolved: result.resolved,
  places: ctx.places.map((p) => ({
    ...p,
    selected: result.selections[p.id] ?? p.selected,
    modes: result.modes[p.id] ?? p.modes,
  })),
})
const ref = (id: string, index = 0): EntryRef => ({ place: id, index })
const use = (target: EntryRef | null, distinct: string[] = []): CompareDraft => ({
  use: target,
  marks: Object.fromEntries(distinct.map((key) => [key, 'distinct' as const])),
  modes: {},
})
const outcomes = (ctx: TwinContext, row: EntryRef, draft: CompareDraft, kept: KeptEntry[] = []) =>
  compare(ctx, row, draft, kept).lines.map((line) => line.outcome)

describe('openComparison', () => {
  it('chooses the one copy in use, and lets that be accepted as it is, once', () => {
    const ctx = context([place('a', ['Tobin']), story(['Tobin'])])
    const draft = openComparison(ctx, ref('a'), [])
    expect(draft).toEqual(use(ref('story')))
    const result = compare(ctx, ref('a'), draft, [])
    expect(result).toMatchObject({ changed: true, inUse: 1, selections: {} })
    const accepted = after(ctx, result)
    expect(duplicateState(accepted, ref('a'))).toBe('resolved')
    const again = openComparison(accepted, ref('a'), [])
    expect(compare(accepted, ref('a'), again, []).changed).toBe(false)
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
    const ctx = context([place('a', ['Tobin'], [0]), story(['Tobin'])], {
      [pairKey(ref('a'), ref('story'))]: 'used',
    })
    const kept = [{ ref: ref('a'), storyCopies: [0] }]
    const draft = openComparison(ctx, ref('a'), kept)
    expect(draft).toEqual(use(ref('a')))
    expect(compare(ctx, ref('a'), draft, kept).changed).toBe(false)
  })

  it('lists copies marked before, so that the mark can be released', () => {
    const key = pairKey(ref('a'), ref('story'))
    const ctx = context([place('a', ['Tobin']), story(['Tobin'])], { [key]: 'distinct' })
    expect(compareList(ctx, ref('a'))).toEqual([ref('a'), ref('story')])
    const draft = openComparison(ctx, ref('a'), [])
    expect(draft).toEqual(use(null, [key]))
    const released = compare(
      ctx,
      ref('a'),
      toggleMark(draft, ref('a'), ref('story'), 'distinct'),
      [],
    )
    expect(released).toMatchObject({ changed: true, resolved: {} })
  })
})

describe('the selectors', () => {
  it('keeps one "Use this one" and turns it off when pressed again', () => {
    const draft = toggleUse(use(ref('a')), ref('b'))
    expect(draft.use).toEqual(ref('b'))
    expect(toggleUse(draft, ref('b')).use).toBeNull()
  })

  it('changes a mark only when it is pressed itself', () => {
    const marked = toggleMark(use(ref('b')), ref('a'), ref('b'), 'distinct')
    expect(marked).toEqual(use(null, [pairKey(ref('a'), ref('b'))]))
    expect(toggleUse(marked, ref('a')).marks).toEqual(marked.marks)
    expect(toggleMark(marked, ref('a'), ref('b'), 'distinct')).toEqual(use(null))
  })

  it('does not let a marked copy be used', () => {
    const key = pairKey(ref('a'), ref('b'))
    const places = [place('a', ['Tobin'], [0]), place('b', ['Tobin'])]
    const ctx = context(places, { [key]: 'distinct' })
    const draft = use(ref('b'), [key])
    const result = compare(ctx, ref('a'), draft, [])
    expect(result.lines[1]).toMatchObject({ blocked: 'mark', used: false })
    expect(result.selections).toEqual({})
  })
})

describe('compare', () => {
  it('uses an incoming entry and disables the story copy on import', () => {
    const ctx = context([place('a', ['Tobin', 'Tobin'], [1]), story(['Tobin'])])
    const result = compare(ctx, ref('a'), use(ref('a')), [])
    expect(result.lines.map((line) => line.outcome)).toEqual([
      'will be selected',
      'will be unselected',
      'will be set to Disabled',
    ])
    expect(result.selections).toEqual({ a: [0] })
    expect(result.kept).toEqual([{ ref: ref('a'), storyCopies: [0] }])
  })

  it('leaves a story copy that is Disabled alone', () => {
    const disabledCopy = context([place('a', ['Tobin']), story(['Tobin'], ['never'])])
    expect(outcomes(disabledCopy, ref('a'), use(ref('a')))).toEqual([
      'will be selected',
      'stays Disabled',
    ])
  })

  it('disables the story copy only once a Disabled entry used is made active', () => {
    const at = (mode: EntryInjectionMode) =>
      context([place('a', ['Tobin'], [0], 'lorebook', [mode]), story(['Tobin'])])
    const result = compare(at('never'), ref('a'), use(ref('a')), [])
    expect(result.changed).toBe(true)
    expect(result.lines.map((line) => line.outcome)).toEqual([
      'stays selected',
      'stays Automatic while the entry in use is Disabled',
    ])
    expect(storyCopiesToDisable(result.kept, [0], ['never'])).toEqual([])
    expect(storyCopiesToDisable(result.kept, [0], ['keyword'])).toEqual([0])
    const applied = after(at('never'), result)
    expect(duplicateState(applied, ref('a'), result.kept)).toBe('resolved')
    const reopened = openComparison(applied, ref('a'), result.kept)
    expect(reopened.use).toEqual(ref('a'))
    const again = compare(applied, ref('a'), reopened, result.kept)
    expect(again.changed).toBe(false)
  })

  it('replaces a marked copy that the other entry used does match', () => {
    const ctx = context([place('a', ['Tobin', 'Tobin']), story(['Tobin'])])
    const draft = use(ref('a', 1), [pairKey(ref('a'), ref('story'))])
    const result = compare(ctx, ref('a'), draft, [])
    expect(result.lines[2]).toMatchObject({
      mark: 'distinct',
      outcome: 'will be set to Disabled',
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
    const ctx = context([place('a', ['Tobin', 'Tobin'], [1]), story(['Tobin'])], {
      [pairKey(ref('a'), ref('story'))]: 'distinct',
    })
    const draft = openComparison(ctx, ref('a'), [])
    expect(draft.use).toBeNull()
    expect(compare(ctx, ref('a'), draft, []).changed).toBe(false)
  })

  it('uses the story copy again after an incoming one was chosen', () => {
    const ctx = context([place('a', ['Tobin'], [0]), story(['Tobin'])])
    const kept = [{ ref: ref('a'), storyCopies: [0] }]
    const result = compare(ctx, ref('a'), use(ref('story')), kept)
    expect(result.lines.map((line) => line.outcome)).toEqual([
      'will be unselected',
      'will no longer be set to Disabled',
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
      'will be unselected',
      'stays selected',
      'stays selected',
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
    const draft = toggleMark(
      openComparison(ctx, ref('a'), kept),
      ref('a'),
      ref('story'),
      'distinct',
    )
    expect(outcomes(ctx, ref('a'), draft, kept)).toEqual([
      'stays selected',
      'will no longer be set to Disabled',
    ])
  })

  it('selects this entry when its last duplicate in use is marked', () => {
    const ctx = context([place('a', ['Tobin']), place('b', ['Tobin'], [0]), story(['Tobin'])])
    const open = openComparison(ctx, ref('a'), [])
    const one = toggleMark(open, ref('a'), ref('story'), 'distinct')
    expect(outcomes(ctx, ref('a'), one)[0]).toBe('stays unselected')
    const both = toggleMark(one, ref('a'), ref('b'), 'distinct')
    expect(outcomes(ctx, ref('a'), both)).toEqual([
      'will be selected',
      'stays selected',
      'stays Automatic',
    ])
    expect(compare(ctx, ref('a'), both, []).selections).toEqual({ a: [0] })
    const released = toggleMark(both, ref('a'), ref('b'), 'distinct')
    expect(outcomes(ctx, ref('a'), released)[0]).toBe('stays unselected')
  })

  it('does not select this entry for a mark from before', () => {
    const ctx = context([place('a', ['Tobin']), story(['Tobin'])], {
      [pairKey(ref('a'), ref('story'))]: 'distinct',
    })
    const draft = openComparison(ctx, ref('a'), [])
    expect(compare(ctx, ref('a'), draft, [])).toMatchObject({ changed: false, selections: {} })
  })

  it('does not select this entry over another one picked', () => {
    const ctx = context([place('a', ['Tobin']), place('b', ['Tobin']), story(['Tobin'])])
    const draft = use(ref('b'), [pairKey(ref('a'), ref('story'))])
    expect(outcomes(ctx, ref('a'), draft).slice(0, 2)).toEqual([
      'stays unselected',
      'will be selected',
    ])
  })

  it("cannot drop a card's copy unless it is marked", () => {
    const ctx = context([place('a', ['Tobin']), place('card', ['Tobin'], [], 'card')])
    const draft = openComparison(ctx, ref('a'), [])
    expect(draft.use).toEqual(ref('card'))
    const blocked = compare(ctx, ref('a'), use(ref('a')), [])
    expect(blocked.lines[0]).toMatchObject({ blocked: 'card', used: false })
    const marked = toggleUse(toggleMark(draft, ref('a'), ref('card'), 'distinct'), ref('a'))
    expect(outcomes(ctx, ref('a'), marked)).toEqual(['will be selected', 'always imported'])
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

describe('resolving pairs', () => {
  const pair = (a: EntryRef, b: EntryRef) => pairKey(a, b)

  it('settles every pair on the screen, pairs between two matches included', () => {
    const ctx = context([place('a', ['Tobin']), place('b', ['Tobin'], [0]), place('c', ['Tobin'])])
    const result = compare(ctx, ref('a'), use(ref('b')), [])
    expect(result.resolved).toEqual({
      [pair(ref('a'), ref('b'))]: 'used',
      [pair(ref('a'), ref('c'))]: 'used',
      [pair(ref('b'), ref('c'))]: 'used',
    })
  })

  it('leaves a pair whose two entries both stay in use', () => {
    // All match Mara; of the others, only the two named Ana match each other.
    const ctx = context([
      place('a', ['Mara/Ana/Bel'], [0]),
      place('b', ['Ana'], [0]),
      place('c', ['Ana'], [0]),
      place('d', ['Bel'], [0]),
    ])
    const result = compare(ctx, ref('a'), use(ref('d')), [])
    const next = after(ctx, result)
    expect(result.selections).toEqual({ a: [] })
    expect(isResolved(next, ref('b'), ref('c'))).toBe(false)
    expect(duplicateState(next, ref('a'))).toBe('resolved')
    expect(duplicateState(next, ref('b'))).toBe('flagged')
  })

  it('keeps an earlier choice when a third copy replaces the one used', () => {
    const first = context([place('a', ['Tobin'], [0]), place('b', ['Tobin'], [0])])
    const ctx = after(first, compare(first, ref('a'), use(ref('a')), []))
    const places = [...ctx.places, place('d', ['Tobin'])]
    const wider = { ...ctx, places, index: buildTwinIndex(places) }
    const next = after(wider, compare(wider, ref('a'), use(ref('d')), []))
    expect(isResolved(next, ref('a'), ref('b'))).toBe(true)
    expect(duplicateState(next, ref('b'))).toBe('resolved')
  })

  it('covers only the marked pair, and keeps both entries', () => {
    const ctx = context([place('a', ['Tobin']), place('b', ['Tobin'], [0]), story(['Tobin'])])
    const draft = toggleMark(use(null), ref('a'), ref('b'), 'accepted')
    const result = compare(ctx, ref('a'), draft, [])
    expect(result.resolved).toEqual({ [pair(ref('a'), ref('b'))]: 'accepted' })
    expect(duplicateState(after(ctx, result), ref('a'))).toBe('flagged')
  })

  it('selects the match when it is the one left out', () => {
    const ctx = context([place('a', ['Tobin'], [0]), place('b', ['Tobin'])])
    const draft = toggleMark(openComparison(ctx, ref('a'), []), ref('a'), ref('b'), 'accepted')
    expect(compare(ctx, ref('a'), draft, []).selections).toEqual({ b: [0] })
  })

  it('selects only one of two marked matches that match each other', () => {
    const ctx = context([place('a', ['Tobin'], [0]), place('b', ['Tobin']), place('c', ['Tobin'])])
    const one = toggleMark(use(null), ref('a'), ref('b'), 'accepted')
    const both = toggleMark(one, ref('a'), ref('c'), 'accepted')
    expect(compare(ctx, ref('a'), both, []).selections).toEqual({ b: [0] })
  })

  it('leaves a marked story entry Disabled', () => {
    const ctx = context([place('a', ['Tobin'], [0]), story(['Tobin'], ['never'])])
    const draft = toggleMark(use(null), ref('a'), ref('story'), 'accepted')
    expect(outcomes(ctx, ref('a'), draft)).toEqual(['stays selected', 'stays Disabled'])
  })

  it('replaces one mark by the other without selecting anything', () => {
    const key = pair(ref('a'), ref('b'))
    const ctx = context([place('a', ['Tobin']), place('b', ['Tobin'], [0])], { [key]: 'distinct' })
    const draft = toggleMark(use(null, [key]), ref('a'), ref('b'), 'accepted')
    expect(draft.marks).toEqual({ [key]: 'accepted' })
    expect(compare(ctx, ref('a'), draft, [])).toMatchObject({ changed: true, selections: {} })
  })

  it('changes the Context Inclusion of a selected entry in any lorebook, settling nothing', () => {
    const ctx = context([place('a', ['Tobin']), place('b', ['Tobin', 'Mara'], [0, 1])])
    const draft = setMode(setMode(use(null), ref('b'), 'never'), ref('a'), 'always')
    expect(compare(ctx, ref('a'), draft, [])).toMatchObject({
      changed: true,
      modes: { b: ['never', 'keyword'] },
      resolved: {},
    })
  })
})
