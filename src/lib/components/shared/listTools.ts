export interface FilterOption<V extends string> {
  value: V
  label: string
}

/** ADR(list-filters-exclusive-or-overlapping): only an exclusive filter can count its options. */
export type ListFilter<V extends string> =
  | {
      /** Every row falls under exactly one option. */
      mode: 'exclusive'
      options: (FilterOption<V> & { count: number })[]
      presets?: { label: string; values: V[] }[]
    }
  | {
      /** A row can match options of several groups at once. */
      mode: 'overlapping'
      groups: { label?: string; options: FilterOption<V>[] }[]
    }

export interface ListSort<S extends string> {
  options: { value: S; label: string; hint?: string }[]
  reversible?: boolean
}
