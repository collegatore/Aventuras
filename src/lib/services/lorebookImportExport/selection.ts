/**
 * Which entries of a lorebook go into a story, and which of them have a twin elsewhere.
 *
 * ADR(exact-lorebook-twins): an exact rule, not the fuzzy matcher of `services/duplicates/`.
 */

import type { Entry, EntryInjectionMode, EntryType } from '#lib/types/index.ts'
import { termKey } from '#lib/utils/text.ts'
import { groupNarrows } from '#lib/utils/filterGroup.ts'
import type { ImportedEntry } from './types'

export type PlaceEntry = Pick<
  ImportedEntry,
  'name' | 'type' | 'description' | 'aliases' | 'keywords'
>

/** Somewhere an entry can have a twin. A card's entries are always imported, so all count as selected. */
export interface EntryPlace {
  id: string
  name: string
  kind: 'lorebook' | 'card' | 'story'
  entries: readonly PlaceEntry[]
  /** Indices into `entries`, in lorebook order; unused for a card or the story. */
  selected: readonly number[]
  /** Context Inclusion per entry, parallel to `entries`. */
  modes: readonly EntryInjectionMode[]
}

export interface EntryRef {
  place: string
  index: number
}

/** The reader's own word on a pair: a false alarm, or real duplicates they will manage. */
export type PairMark = 'distinct' | 'accepted'

/** How pairs of twins were settled, by `pairKey`; `used` is one copy chosen over the other. */
export type Resolutions = Readonly<Record<string, PairMark | 'used'>>

export interface TwinContext {
  places: readonly EntryPlace[]
  index: TwinIndex
  resolved: Resolutions
}

/** Every entry by its name and aliases; built once, since selections do not change it. */
export type TwinIndex = ReadonlyMap<string, readonly EntryRef[]>

export const STORY_PLACE = 'story'

export function storyPlace(entries: readonly Entry[]): EntryPlace {
  return {
    id: STORY_PLACE,
    name: 'this story',
    kind: 'story',
    entries: entries.map((entry) => ({
      name: entry.name,
      type: entry.type,
      description: entry.description,
      aliases: entry.aliases,
      keywords: entry.injection.keywords,
    })),
    selected: [],
    modes: entries.map((entry) => entry.injection.mode),
  }
}

export function refKey(ref: EntryRef): string {
  return `${ref.place}#${ref.index}`
}

/** Everywhere a twin can be when `lorebook` is imported into an open story. */
export function storyImportPlaces(
  lorebook: { id: string; name: string; entries: readonly ImportedEntry[] },
  storyEntries: readonly Entry[],
): EntryPlace[] {
  const story = storyPlace(storyEntries)
  return [
    {
      ...lorebook,
      kind: 'lorebook',
      selected: initialSelection(lorebook.entries, [story]),
      modes: lorebookModes(lorebook.entries),
    },
    story,
  ]
}

export function sameRef(a: EntryRef, b: EntryRef): boolean {
  return a.place === b.place && a.index === b.index
}

export function pairKey(a: EntryRef, b: EntryRef): string {
  return [refKey(a), refKey(b)].sort().join('|')
}

function refsOf(key: string): EntryRef[] {
  return key.split('|').map((ref) => {
    const at = ref.lastIndexOf('#')
    return { place: ref.slice(0, at), index: Number(ref.slice(at + 1)) }
  })
}

export function resolutionsWithout(resolved: Resolutions, place: string): Resolutions {
  return Object.fromEntries(
    Object.entries(resolved).filter(([key]) => refsOf(key).every((ref) => ref.place !== place)),
  )
}

export function markOf(ctx: TwinContext, a: EntryRef, b: EntryRef): PairMark | null {
  const resolution = ctx.resolved[pairKey(a, b)]
  return resolution === 'used' ? null : (resolution ?? null)
}

type Named = Pick<PlaceEntry, 'name' | 'type' | 'aliases'>

/** Alias against alias does not count: two people can share a short form such as "the Captain". */
export function isTwin(a: Named, b: Named): boolean {
  if (a.type !== b.type) return false
  const nameA = termKey(a.name)
  const nameB = termKey(b.name)
  return (
    nameA === nameB ||
    b.aliases.some((alias) => termKey(alias) === nameA) ||
    a.aliases.some((alias) => termKey(alias) === nameB)
  )
}

function termsOf(entry: Named): Set<string> {
  return new Set([entry.name, ...entry.aliases].map(termKey))
}

export function buildTwinIndex(places: readonly EntryPlace[]): TwinIndex {
  const index = new Map<string, EntryRef[]>()
  for (const place of places) {
    place.entries.forEach((entry, i) => {
      for (const term of termsOf(entry)) {
        const refs = index.get(term)
        if (refs) refs.push({ place: place.id, index: i })
        else index.set(term, [{ place: place.id, index: i }])
      }
    })
  }
  return index
}

export function placeOf(ctx: Pick<TwinContext, 'places'>, ref: EntryRef): EntryPlace {
  return ctx.places.find((place) => place.id === ref.place)!
}

export function entryAt(ctx: Pick<TwinContext, 'places'>, ref: EntryRef): PlaceEntry {
  return placeOf(ctx, ref).entries[ref.index]
}

/** Every entry in `ctx` sharing a term with `entry` that the rule calls its twin, in place order. */
function matches(ctx: TwinContext, entry: Named): EntryRef[] {
  const found = new Map<string, EntryRef>()
  for (const term of termsOf(entry)) {
    for (const ref of ctx.index.get(term) ?? []) {
      if (isTwin(entry, entryAt(ctx, ref))) found.set(refKey(ref), ref)
    }
  }
  const order = new Map(ctx.places.map((place, i) => [place.id, i]))
  return [...found.values()].sort(
    (a, b) => order.get(a.place)! - order.get(b.place)! || a.index - b.index,
  )
}

/**
 * Selected or not, marked or not, its own lorebook included. Two entries of one card do not count,
 * since both are always imported, nor do two of the story's.
 */
export function twinsOf(ctx: TwinContext, ref: EntryRef): EntryRef[] {
  const ownCounts = placeOf(ctx, ref).kind === 'lorebook'
  return matches(ctx, entryAt(ctx, ref)).filter(
    (twin) => !sameRef(twin, ref) && (ownCounts || twin.place !== ref.place),
  )
}

/** The twins that an entry cannot be imported beside without the reader deciding so. */
export function unmarkedTwinsOf(ctx: TwinContext, ref: EntryRef): EntryRef[] {
  return twinsOf(ctx, ref).filter((twin) => !markOf(ctx, ref, twin))
}

export function isInUse(ctx: Pick<TwinContext, 'places'>, ref: EntryRef): boolean {
  const place = placeOf(ctx, ref)
  return place.kind !== 'lorebook' || place.selected.includes(ref.index)
}

/**
 * Whether the entry counts in settling a pair. A story copy that a selected entry was kept over does
 * not, even while that entry is Disabled, or choosing a Disabled entry could never settle its pair.
 */
export function holdsPlace(
  ctx: Pick<TwinContext, 'places'>,
  ref: EntryRef,
  kept: readonly KeptEntry[] = [],
): boolean {
  const place = placeOf(ctx, ref)
  if (place.kind !== 'story') return isInUse(ctx, ref)
  const gaveWay = kept.some(
    (entry) => entry.storyCopies.includes(ref.index) && isInUse(ctx, entry.ref),
  )
  return place.modes[ref.index] !== 'never' && !gaveWay
}

export function isResolved(
  ctx: TwinContext,
  a: EntryRef,
  b: EntryRef,
  kept: readonly KeptEntry[] = [],
): boolean {
  if (markOf(ctx, a, b)) return true
  const holding = [a, b].filter((ref) => holdsPlace(ctx, ref, kept)).length
  return holding === 0 || (holding === 1 && ctx.resolved[pairKey(a, b)] === 'used')
}

/**
 * Forgets the choices whose two copies are both in use again. Run it after every change of a
 * selection: unselecting one of them later must not bring the choice back.
 */
export function pruneUsed(ctx: TwinContext, kept: readonly KeptEntry[] = []): Resolutions {
  return Object.fromEntries(
    Object.entries(ctx.resolved).filter(
      ([key, resolution]) =>
        resolution !== 'used' || !refsOf(key).every((ref) => holdsPlace(ctx, ref, kept)),
    ),
  )
}

/** Null without twins; `flagged` while any pair of the entry is unresolved. */
export function duplicateState(
  ctx: TwinContext,
  ref: EntryRef,
  kept: readonly KeptEntry[] = [],
): 'flagged' | 'resolved' | null {
  const twins = twinsOf(ctx, ref)
  if (twins.length === 0) return null
  return twins.every((twin) => isResolved(ctx, ref, twin, kept)) ? 'resolved' : 'flagged'
}

/** Twins within the lorebook do not count, so they all start selected. */
export function initialSelection(
  entries: readonly PlaceEntry[],
  elsewhere: readonly EntryPlace[],
): number[] {
  const ctx: TwinContext = { places: elsewhere, index: buildTwinIndex(elsewhere), resolved: {} }
  return entries.flatMap((entry, i) =>
    matches(ctx, entry).some((twin) => isInUse(ctx, twin)) ? [] : [i],
  )
}

/** How many of the lorebook's entries are flagged, and how many of those are not selected. */
export function flaggedCounts(
  ctx: TwinContext,
  placeId: string,
): { flagged: number; leftOut: number } {
  const refs = (ctx.places.find((place) => place.id === placeId)?.entries ?? [])
    .map((_, index) => ({ place: placeId, index }))
    .filter((ref) => duplicateState(ctx, ref) === 'flagged')
  return { flagged: refs.length, leftOut: refs.filter((ref) => !isInUse(ctx, ref)).length }
}

/** An incoming entry kept over the story's copies, which are disabled if it is still kept on import. */
export interface KeptEntry {
  ref: EntryRef
  storyCopies: number[]
}

/** Leaves the story's `copy` enabled: whatever was kept over it, or only `by`. */
export function releaseStoryCopy(
  kept: readonly KeptEntry[],
  copy: number,
  by?: EntryRef,
): KeptEntry[] {
  return kept
    .map((entry) =>
      by && !sameRef(entry.ref, by)
        ? entry
        : { ...entry, storyCopies: entry.storyCopies.filter((index) => index !== copy) },
    )
    .filter((entry) => entry.storyCopies.length > 0)
}

/** Indices of the story entries to disable: only for a kept entry that is imported and active. */
export function storyCopiesToDisable(
  kept: readonly KeptEntry[],
  selected: readonly number[],
  modes: readonly EntryInjectionMode[],
): number[] {
  const copies = kept
    .filter(({ ref }) => selected.includes(ref.index) && modes[ref.index] !== 'never')
    .flatMap(({ storyCopies }) => storyCopies)
  return [...new Set(copies)]
}

/** Select-all over what is shown; hidden entries keep their state. */
export function visibleToggle(
  selected: readonly number[],
  visible: readonly number[],
  checked: boolean,
): number[] {
  if (!checked) {
    const hidden = new Set(visible)
    return selected.filter((index) => !hidden.has(index))
  }
  return [...new Set([...selected, ...visible])].sort((a, b) => a - b)
}

export function lorebookModes(
  entries: readonly Pick<ImportedEntry, 'injectionMode'>[],
): EntryInjectionMode[] {
  return entries.map((entry) => entry.injectionMode)
}

/** Sets the visible selected entries to `mode`, or each back to the lorebook's own. */
export function setVisibleMode(
  modes: readonly EntryInjectionMode[],
  entries: readonly Pick<ImportedEntry, 'injectionMode'>[],
  selected: readonly number[],
  visible: readonly number[],
  mode: EntryInjectionMode | 'lorebook',
): EntryInjectionMode[] {
  const chosen = new Set(selected)
  const next = [...modes]
  for (const index of visible) {
    if (chosen.has(index)) next[index] = mode === 'lorebook' ? entries[index].injectionMode : mode
  }
  return next
}

export function disabledCount(
  modes: readonly EntryInjectionMode[],
  selected: readonly number[],
): number {
  return selected.filter((index) => modes[index] === 'never').length
}

/** The selected entries, each with its chosen Context Inclusion. */
export function chosenEntries<T extends Pick<ImportedEntry, 'injectionMode'>>(
  entries: readonly T[],
  selected: readonly number[],
  modes: readonly EntryInjectionMode[],
): T[] {
  return selected.map((index) => ({ ...entries[index], injectionMode: modes[index] }))
}

export const ENTRY_TYPES: readonly EntryType[] = [
  'character',
  'location',
  'item',
  'faction',
  'concept',
  'event',
]
export const INJECTION_MODES: readonly EntryInjectionMode[] = ['always', 'keyword', 'never']
export const INJECTION_MODE_LABELS: Record<EntryInjectionMode, string> = {
  always: 'Always Active',
  keyword: 'Automatic',
  never: 'Disabled',
}

/** One tick of the picker's filter; the three groups share no value. */
export type EntryFilterValue =
  EntryType | EntryInjectionMode | 'selected' | 'unselected' | 'duplicates'
export type EntrySort = 'lorebook' | 'name' | 'type'

const SELECTION_STATES = ['selected', 'unselected'] as const

/** Whether the filter hides anything. */
export function entryFilterActive(filter: readonly EntryFilterValue[]): boolean {
  const isTicked = (value: EntryFilterValue) => filter.includes(value)
  return (
    isTicked('duplicates') ||
    groupNarrows<EntryFilterValue>(SELECTION_STATES, isTicked) ||
    groupNarrows<EntryFilterValue>(ENTRY_TYPES, isTicked) ||
    groupNarrows<EntryFilterValue>(INJECTION_MODES, isTicked)
  )
}

export interface EntryListQuery {
  search: string
  filter: readonly EntryFilterValue[]
  sort: EntrySort
  reversed: boolean
}

/**
 * Indices to list. Ticks in one group widen the list, and the groups narrow it together, as does
 * "Duplicates only". A group with nothing ticked is off.
 */
export function visibleEntries(
  entries: readonly PlaceEntry[],
  modes: readonly EntryInjectionMode[],
  selected: readonly number[],
  query: EntryListQuery,
  hasTwin: (index: number) => boolean,
): number[] {
  const ticked = new Set(query.filter)
  const chosen = new Set(selected)
  const passes = (group: readonly EntryFilterValue[]) => {
    const narrows = groupNarrows(group, (value) => ticked.has(value))
    return (value: EntryFilterValue) => !narrows || ticked.has(value)
  }
  const passesSelection = passes(SELECTION_STATES)
  const passesType = passes(ENTRY_TYPES)
  const passesMode = passes(INJECTION_MODES)
  const search = termKey(query.search)
  const shown = entries.flatMap((entry, index) => {
    if (!passesType(entry.type) || !passesMode(modes[index])) return []
    if (!passesSelection(chosen.has(index) ? 'selected' : 'unselected')) return []
    if (ticked.has('duplicates') && !hasTwin(index)) return []
    const texts = [entry.name, ...entry.aliases, ...entry.keywords, entry.description]
    return !search || texts.some((text) => termKey(text).includes(search)) ? [index] : []
  })
  if (query.sort !== 'lorebook') {
    const byName = (a: number, b: number) => entries[a].name.localeCompare(entries[b].name)
    const byType = (a: number, b: number) =>
      ENTRY_TYPES.indexOf(entries[a].type) - ENTRY_TYPES.indexOf(entries[b].type)
    shown.sort((a, b) => (query.sort === 'type' ? byType(a, b) : 0) || byName(a, b) || a - b)
  }
  return query.reversed ? shown.reverse() : shown
}
