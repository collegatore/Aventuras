/**
 * Whether a filter group hides anything: some of its options are ticked, but not all of them.
 * ADR(list-filters-exclusive-or-overlapping)
 */
export function groupNarrows<V>(options: readonly V[], isTicked: (option: V) => boolean): boolean {
  const ticked = options.filter(isTicked).length
  return ticked > 0 && ticked < options.length
}
