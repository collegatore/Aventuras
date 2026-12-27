/**
 * The Compare screen: one entry beside each of its possible duplicates. A draft holds what the
 * reader has pressed, and nothing else changes until it is applied. ADR(exact-lorebook-twins)
 */
import { termKey } from '#lib/utils/text.ts'
import {
  INJECTION_MODE_LABELS,
  entryAt,
  isInUse,
  pairKey,
  placeOf,
  releaseStoryCopy,
  sameRef,
  storyCopiesToDisable,
  twinsOf,
  visibleToggle,
  type EntryRef,
  type KeptEntry,
  type TwinContext,
} from './selection'

export interface CompareDraft {
  /** The copy to use, or null while nothing is chosen, which leaves every copy as it is. */
  use: EntryRef | null
  /** The copies marked "Not a duplicate" of the row's entry, as `pairKey` strings. */
  distinct: readonly string[]
}

export interface CompareLine {
  ref: EntryRef
  used: boolean
  /** Marked "Not a duplicate". */
  distinct: boolean
  /** Why "Use this one" is off: the entry is marked, or a card's copy would have to give way. */
  blocked: 'distinct' | 'card' | null
  /** What applying leaves the entry as. */
  outcome: string
  changes: boolean
}

export interface Comparison {
  lines: CompareLine[]
  /** How many of the entries end up active in the story. */
  inUse: number
  changed: boolean
  /** New selection of each place that changes. */
  selections: Record<string, number[]>
  pairs: string[]
  kept: KeptEntry[]
}

/** The row's entry, then its twins, those marked "Not a duplicate" included. */
export function compareList(ctx: TwinContext, row: EntryRef): EntryRef[] {
  return [row, ...twinsOf({ ...ctx, pairs: [] }, row)]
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
  const distinct = list
    .slice(1)
    .map((ref) => pairKey(row, ref))
    .filter((key) => ctx.pairs.includes(key))
  const pending = pendingDisabled(ctx, row, kept)
  const active = list.filter(
    (ref) => !distinct.includes(pairKey(row, ref)) && isActive(ctx, ref, pending),
  )
  const [only] = active
  // A marked copy can still be a twin of the one in use; choosing that one would drop the copy.
  const settled =
    active.length === 1 &&
    !twinsOf(ctx, only).some(
      (twin) => distinct.includes(pairKey(row, twin)) && isActive(ctx, twin, pending),
    )
  return { use: settled ? only : null, distinct }
}

export function toggleUse(draft: CompareDraft, ref: EntryRef): CompareDraft {
  return { ...draft, use: draft.use && sameRef(draft.use, ref) ? null : ref }
}

/** Marking the copy in use leaves nothing chosen, as it is no longer one of the duplicates. */
export function toggleDistinct(draft: CompareDraft, row: EntryRef, ref: EntryRef): CompareDraft {
  const key = pairKey(row, ref)
  if (draft.distinct.includes(key)) {
    return { ...draft, distinct: draft.distinct.filter((other) => other !== key) }
  }
  return {
    use: draft.use && sameRef(draft.use, ref) ? null : draft.use,
    distinct: [...draft.distinct, key],
  }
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
  const isDistinct = (ref: EntryRef) => draft.distinct.includes(pairKey(row, ref))
  const keys = list.slice(1).map((ref) => pairKey(row, ref))
  const pairs = [...ctx.pairs.filter((pair) => !keys.includes(pair)), ...draft.distinct]
  const next = { ...ctx, pairs }

  // Twins are not transitive: a copy that matches only the row's entry is no rival of another copy,
  // and a mark covers only the pair with the row's entry, so a marked copy can be one.
  const rivals = (ref: EntryRef) => {
    const twins = twinsOf(next, ref)
    return list.filter((other) => twins.some((twin) => sameRef(twin, other)))
  }
  const blockedFor = (ref: EntryRef): CompareLine['blocked'] => {
    if (isDistinct(ref)) return 'distinct'
    return rivals(ref).some((other) => placeOf(ctx, other).kind === 'card') ? 'card' : null
  }

  let after = kept.map((entry) => entry)
  for (const ref of list) {
    if (placeOf(ctx, ref).kind === 'story' && isDistinct(ref)) {
      after = releaseStoryCopy(after, ref.index, row)
    }
  }

  const use = draft.use && !blockedFor(draft.use) ? draft.use : null
  const selections: Record<string, number[]> = {}
  if (use) {
    const place = placeOf(ctx, use)
    const giveWay = rivals(use)
    for (const other of giveWay) {
      if (placeOf(ctx, other).kind !== 'lorebook' || !isInUse(ctx, other)) continue
      const current = selections[other.place] ?? placeOf(ctx, other).selected
      selections[other.place] = current.filter((index) => index !== other.index)
    }
    if (!isInUse(ctx, use)) {
      selections[use.place] = visibleToggle(
        selections[use.place] ?? place.selected,
        [use.index],
        true,
      )
    }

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

  // A mark set now says the row's entry was left out by mistake, unless another duplicate is in use.
  // Marks from before do not count, so an entry unselected since then stays so.
  const newlyMarked = draft.distinct.some((key) => !ctx.pairs.includes(key))
  if (newlyMarked && !use && placeOf(ctx, row).kind === 'lorebook' && !isInUse(ctx, row)) {
    const pending = pendingDisabled(ctx, row, after)
    const others = list.slice(1).filter((ref) => !isDistinct(ref))
    if (!others.some((ref) => isActive(ctx, ref, pending))) {
      selections[row.place] = visibleToggle(placeOf(ctx, row).selected, [row.index], true)
    }
  }

  const result: TwinContext = {
    ...next,
    places: ctx.places.map((place) => ({
      ...place,
      selected: selections[place.id] ?? place.selected,
    })),
  }
  const pendingBefore = pendingDisabled(ctx, row, kept)
  const pendingAfter = pendingDisabled(result, row, after)

  /** Whether the entry used replaces this story copy once it is no longer Disabled itself. */
  const isWaiting = (copy: number) =>
    !!use &&
    !pendingAfter.includes(copy) &&
    after.some((entry) => sameRef(entry.ref, use) && entry.storyCopies.includes(copy))

  const lines = list.map((ref): CompareLine => {
    const place = placeOf(ctx, ref)
    const state = {
      ref,
      used: !!use && sameRef(use, ref),
      distinct: isDistinct(ref),
      blocked: blockedFor(ref),
    }
    if (place.kind === 'card') return { ...state, outcome: 'Always imported', changes: false }
    if (place.kind === 'story') {
      const was = pendingBefore.includes(ref.index)
      const is = pendingAfter.includes(ref.index)
      const outcome = is
        ? 'Will be set to Disabled when you import'
        : was
          ? 'Will no longer be set to Disabled'
          : `Stays ${INJECTION_MODE_LABELS[place.modes[ref.index]]}${
              isWaiting(ref.index) ? ' while the entry in use is Disabled' : ''
            }`
      return { ...state, outcome, changes: is !== was }
    }
    const was = isInUse(ctx, ref)
    const is = isInUse(result, ref)
    const outcome = `${is === was ? 'Stays' : 'Will be'} ${is ? 'selected' : 'unselected'}`
    return { ...state, outcome, changes: is !== was }
  })

  return {
    lines,
    inUse: list.filter((ref) => isActive(result, ref, pendingAfter)).length,
    changed:
      lines.some((line) => line.changes) ||
      after.some(({ ref, storyCopies }) =>
        storyCopies.some(
          (copy) =>
            !pendingBefore.includes(copy) &&
            !kept.some((entry) => sameRef(entry.ref, ref) && entry.storyCopies.includes(copy)),
        ),
      ) ||
      keys.some((key) => ctx.pairs.includes(key) !== draft.distinct.includes(key)),
    selections,
    pairs,
    kept: after,
  }
}
