/**
 * The Compare screen: one entry beside each of its possible duplicates. A draft holds what the
 * reader has pressed, and nothing else changes until it is applied. ADR(exact-lorebook-twins)
 */
import type { EntryInjectionMode } from '#lib/types/index.ts'
import { termKey } from '#lib/utils/text.ts'
import {
  INJECTION_MODE_LABELS,
  entryAt,
  holdsPlace,
  isInUse,
  isResolved,
  markOf,
  pairKey,
  placeOf,
  pruneUsed,
  refKey,
  releaseStoryCopy,
  sameRef,
  storyCopiesToDisable,
  twinsOf,
  unmarkedTwinsOf,
  visibleToggle,
  type EntryRef,
  type KeptEntry,
  type PairMark,
  type Resolutions,
  type TwinContext,
} from './selection'

export interface CompareDraft {
  /** The copy to use, or null while nothing is chosen, which leaves every copy as it is. */
  use: EntryRef | null
  /** The marks on pairs of the row's entry, by `pairKey`. */
  marks: Readonly<Record<string, PairMark>>
  /** Changed Context Inclusion, by `refKey`. */
  modes: Readonly<Record<string, EntryInjectionMode>>
}

export interface CompareLine {
  ref: EntryRef
  used: boolean
  mark: PairMark | null
  /** Why "Use this one" is off: the entry is marked, or a card's copy would have to give way. */
  blocked: 'mark' | 'card' | null
  mode: EntryInjectionMode
  /** What applying leaves the entry as. */
  outcome: string
  /** Whether it is selected after applying; false for a card's or the story's. */
  selected: boolean
  changes: boolean
}

export interface Comparison {
  lines: CompareLine[]
  /** How many of the entries end up active in the story. */
  inUse: number
  changed: boolean
  /** New selection of each place that changes. */
  selections: Record<string, number[]>
  /** New Context Inclusion of each place that changes. */
  modes: Record<string, EntryInjectionMode[]>
  resolved: Resolutions
  kept: KeptEntry[]
}

/** The row's entry, then its twins, resolved or not. */
export function compareList(ctx: TwinContext, row: EntryRef): EntryRef[] {
  return [row, ...twinsOf(ctx, row)]
}

/** The story's entries that `kept` disables on import, given the rest of `ctx`. */
function pendingDisabled(ctx: TwinContext, row: EntryRef, kept: readonly KeptEntry[]): number[] {
  const own = placeOf(ctx, row)
  return storyCopiesToDisable(kept, own.selected, own.modes)
}

function isActive(ctx: TwinContext, ref: EntryRef, pending: readonly number[]): boolean {
  const place = placeOf(ctx, ref)
  if (place.kind !== 'story') return isInUse(ctx, ref)
  return place.modes[ref.index] !== 'never' && !pending.includes(ref.index)
}

/** The draft the screen opens with: the one copy in use is chosen; with several, none is. */
export function openComparison(
  ctx: TwinContext,
  row: EntryRef,
  kept: readonly KeptEntry[],
): CompareDraft {
  const list = compareList(ctx, row)
  const marks: Record<string, PairMark> = {}
  for (const ref of list.slice(1)) {
    const mark = markOf(ctx, row, ref)
    if (mark) marks[pairKey(row, ref)] = mark
  }
  const active = list.filter((ref) => !marks[pairKey(row, ref)] && holdsPlace(ctx, ref, kept))
  const [only] = active
  // A marked copy can still be a twin of the one in use; choosing that one would drop the copy.
  const settled =
    active.length === 1 &&
    !unmarkedTwinsOf(ctx, only).some(
      (twin) => marks[pairKey(row, twin)] && holdsPlace(ctx, twin, kept),
    )
  return { use: settled ? only : null, marks, modes: {} }
}

export function toggleUse(draft: CompareDraft, ref: EntryRef): CompareDraft {
  return { ...draft, use: draft.use && sameRef(draft.use, ref) ? null : ref }
}

/** Marking the copy in use leaves nothing chosen, as it no longer competes with the row's entry. */
export function toggleMark(
  draft: CompareDraft,
  row: EntryRef,
  ref: EntryRef,
  mark: PairMark,
): CompareDraft {
  const key = pairKey(row, ref)
  const { [key]: current, ...others } = draft.marks
  if (current === mark) return { ...draft, marks: others }
  return {
    ...draft,
    use: draft.use && sameRef(draft.use, ref) ? null : draft.use,
    marks: { ...others, [key]: mark },
  }
}

export function setMode(
  draft: CompareDraft,
  ref: EntryRef,
  mode: EntryInjectionMode,
): CompareDraft {
  return { ...draft, modes: { ...draft.modes, [refKey(ref)]: mode } }
}

/** Why the two match, told of `ref` to a reader of `row`. */
export function matchReason(ctx: TwinContext, row: EntryRef, ref: EntryRef): string {
  const own = entryAt(ctx, row)
  const other = entryAt(ctx, ref)
  if (termKey(own.name) === termKey(other.name)) return 'Same name'
  const alias = other.aliases.find((term) => termKey(term) === termKey(own.name))
  return alias ? `Its alias "${alias}" is this entry's name` : "Its name is this entry's alias"
}

export function compare(
  ctx: TwinContext,
  row: EntryRef,
  draft: CompareDraft,
  kept: readonly KeptEntry[],
): Comparison {
  const list = compareList(ctx, row)
  const markFor = (ref: EntryRef) => draft.marks[pairKey(row, ref)] ?? null

  const resolved: Record<string, PairMark | 'used'> = { ...ctx.resolved }
  for (const ref of list.slice(1)) {
    const key = pairKey(row, ref)
    const mark = markFor(ref)
    if (mark) resolved[key] = mark
    else if (markOf(ctx, row, ref)) delete resolved[key]
  }
  const marked: TwinContext = { ...ctx, resolved }

  // Twins are not transitive: a copy that matches only the row's entry is no rival of another copy,
  // and a mark covers only the pair with the row's entry, so a marked copy can be one.
  const rivals = (ref: EntryRef) => {
    const twins = unmarkedTwinsOf(marked, ref)
    return list.filter((other) => twins.some((twin) => sameRef(twin, other)))
  }
  const blockedFor = (ref: EntryRef): CompareLine['blocked'] => {
    if (markFor(ref)) return 'mark'
    return rivals(ref).some((other) => placeOf(ctx, other).kind === 'card') ? 'card' : null
  }

  let after = [...kept]
  for (const ref of list) {
    if (placeOf(ctx, ref).kind === 'story' && markFor(ref)) {
      after = releaseStoryCopy(after, ref.index, row)
    }
  }

  const use = draft.use && !blockedFor(draft.use) ? draft.use : null
  const selections: Record<string, number[]> = {}
  const modes: Record<string, EntryInjectionMode[]> = {}
  const result = (): TwinContext => ({
    ...marked,
    places: ctx.places.map((place) => ({
      ...place,
      selected: selections[place.id] ?? place.selected,
      modes: modes[place.id] ?? place.modes,
    })),
  })
  const select = (ref: EntryRef, checked: boolean) => {
    const current = selections[ref.place] ?? placeOf(ctx, ref).selected
    selections[ref.place] = visibleToggle(current, [ref.index], checked)
  }

  if (use) {
    const place = placeOf(ctx, use)
    const giveWay = rivals(use)
    for (const other of giveWay) {
      if (placeOf(ctx, other).kind === 'lorebook' && isInUse(ctx, other)) select(other, false)
    }
    if (!isInUse(ctx, use)) select(use, true)

    after = after.filter((entry) => !giveWay.some((other) => sameRef(other, entry.ref)))
    if (place.kind === 'story') {
      after = releaseStoryCopy(after, use.index)
    } else {
      // Recorded for a Disabled entry too: its Context Inclusion can still change before the import.
      const copies = giveWay
        .filter((other) => {
          const { kind, modes } = placeOf(ctx, other)
          return kind === 'story' && modes[other.index] !== 'never'
        })
        .map((other) => other.index)
      const before = after.find((entry) => sameRef(entry.ref, use))?.storyCopies ?? []
      const storyCopies = [...new Set([...before, ...copies])]
      after = after.filter((entry) => !sameRef(entry.ref, use))
      if (storyCopies.length > 0) after.push({ ref: use, storyCopies })
    }
  }

  // A mark set now says both copies are wanted, unless one still has another duplicate in use.
  // Marks from before do not count, so an entry unselected since then stays so.
  const newlyMarked = list.slice(1).filter((ref) => markFor(ref) && !markOf(ctx, row, ref))
  for (const ref of newlyMarked.length > 0 ? [row, ...newlyMarked] : []) {
    const now = result()
    if (isInUse(now, ref)) continue
    if (!unmarkedTwinsOf(now, ref).some((twin) => holdsPlace(now, twin, after))) select(ref, true)
  }

  const chosen = result()
  for (const ref of list) {
    const place = placeOf(ctx, ref)
    const mode = draft.modes[refKey(ref)]
    if (!mode || place.kind !== 'lorebook' || !isInUse(chosen, ref)) continue
    if (mode !== place.modes[ref.index]) {
      modes[ref.place] = (modes[ref.place] ?? [...place.modes]).with(ref.index, mode)
    }
  }

  if (use) {
    for (const ref of list) {
      for (const twin of rivals(ref)) resolved[pairKey(ref, twin)] = 'used'
    }
  }
  const final = result()
  final.resolved = pruneUsed(final, after)

  const pendingBefore = pendingDisabled(ctx, row, kept)
  const pendingAfter = pendingDisabled(final, row, after)

  /** Whether the entry used replaces this story copy once it is no longer Disabled itself. */
  const isWaiting = (copy: number) =>
    !!use &&
    !pendingAfter.includes(copy) &&
    after.some((entry) => sameRef(entry.ref, use) && entry.storyCopies.includes(copy))

  const lines = list.map((ref): CompareLine => {
    const place = placeOf(ctx, ref)
    const mode = placeOf(final, ref).modes[ref.index]
    const state = {
      ref,
      used: !!use && sameRef(use, ref),
      mark: markFor(ref),
      blocked: blockedFor(ref),
      mode,
      selected: false,
    }
    if (place.kind === 'card') return { ...state, outcome: 'always imported', changes: false }
    if (place.kind === 'story') {
      const was = pendingBefore.includes(ref.index)
      const is = pendingAfter.includes(ref.index)
      const outcome = is
        ? 'will be set to Disabled'
        : was
          ? 'will no longer be set to Disabled'
          : `stays ${INJECTION_MODE_LABELS[mode]}${
              isWaiting(ref.index) ? ' while the entry in use is Disabled' : ''
            }`
      return { ...state, outcome, changes: is !== was }
    }
    const was = isInUse(ctx, ref)
    const is = isInUse(final, ref)
    const outcome = `${is === was ? 'stays' : 'will be'} ${is ? 'selected' : 'unselected'}`
    return { ...state, outcome, selected: is, changes: is !== was }
  })

  const newlyKept = after.some(({ ref, storyCopies }) =>
    storyCopies.some(
      (copy) =>
        !pendingBefore.includes(copy) &&
        !kept.some((entry) => sameRef(entry.ref, ref) && entry.storyCopies.includes(copy)),
    ),
  )
  const settles = list.some((ref) =>
    twinsOf(ctx, ref).some(
      (twin) =>
        list.some((other) => sameRef(other, twin)) &&
        !isResolved(ctx, ref, twin, kept) &&
        isResolved(final, ref, twin, after),
    ),
  )
  return {
    lines,
    inUse: list.filter((ref) => isActive(final, ref, pendingAfter)).length,
    changed:
      lines.some((line) => line.changes) ||
      Object.keys(modes).length > 0 ||
      newlyKept ||
      settles ||
      list.slice(1).some((ref) => markOf(ctx, row, ref) !== markFor(ref)),
    selections,
    modes,
    resolved: final.resolved,
    kept: after,
  }
}
