<!--
  Chooses which entries of an Aventuras lorebook go into a story. It writes to no store: the caller
  commits what `onConfirm` gives it. Mount it when it opens, since it reads its props once.
  ADR(entries-from-aventuras-lorebooks): offered for no other format.
-->
<script lang="ts" module>
  import type { EntryInjectionMode } from '#lib/types/index.ts'

  export interface PickedEntries {
    /** Every lorebook's selection by place id, since "Use this one" can change another's. */
    selections: Record<string, number[]>
    /** Context Inclusion of this lorebook's entries. */
    modes: EntryInjectionMode[]
    pairs: string[]
    /** Indices of the story's entries to set to Disabled once the chosen ones are saved. */
    storyCopies: number[]
  }
</script>

<script lang="ts">
  import { untrack } from 'svelte'
  import { Download, ChevronDown, TriangleAlert } from '@lucide/svelte'
  import { LorebookImportExport } from '#lib/services/lorebookImportExport/index.ts'
  import { getResponsiveModalContext } from '#lib/components/ui/responsive-modal/index.ts'
  import ActionModal from '#lib/components/shared/ActionModal.svelte'
  import ListShowingNotice from '#lib/components/shared/ListShowingNotice.svelte'
  import { PAIR_BUTTON } from '#lib/components/shared/buttonPair.ts'
  import ListTools from '#lib/components/shared/ListTools.svelte'
  import type { FilterOption } from '#lib/components/shared/listTools.ts'
  import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.ts'
  import { Button } from '#lib/components/ui/button/index.ts'
  import { Checkbox } from '#lib/components/ui/checkbox/index.ts'
  import LorebookCompareList from './LorebookCompareList.svelte'
  import LorebookEntryPickerRow from './LorebookEntryPickerRow.svelte'

  const {
    ENTRY_TYPES,
    INJECTION_MODES,
    INJECTION_MODE_LABELS,
    badgeFor,
    buildTwinIndex,
    compare,
    compareList,
    disabledCount,
    entryFilterActive,
    openComparison,
    setVisibleMode,
    storyCopiesToDisable,
    toggleDistinct,
    toggleUse,
    twinsOf,
    visibleEntries,
    visibleToggle,
  } = LorebookImportExport

  type EntryRef = LorebookImportExport.EntryRef
  type FilterValue = LorebookImportExport.EntryFilterValue

  interface Props {
    /** In a story the action imports; in a wizard it keeps the choice for the story to come. */
    mode: 'story' | 'wizard'
    /** The lorebook being chosen from, among `places`. */
    placeId: string
    /** Its entries, for the Context Inclusion the lorebook itself gives them. */
    entries: readonly LorebookImportExport.ImportedEntry[]
    /** Everywhere a twin can be, this lorebook included. */
    places: readonly LorebookImportExport.EntryPlace[]
    pairs?: readonly string[]
    busy?: boolean
    onConfirm: (picked: PickedEntries) => void
    onCancel: () => void
  }

  let {
    mode,
    placeId,
    entries: entriesProp,
    places: placesProp,
    pairs: pairsProp = [],
    busy = false,
    onConfirm,
    onCancel,
  }: Props = $props()

  const uid = $props.id()

  // Crossing the phone width would otherwise rebuild the modal this opened from, and the picker in it.
  const outer = getResponsiveModalContext()
  $effect(() => outer?.holdVariant())

  // Read once: the choices are indices, which a list changing underneath would misplace.
  const entries = untrack(() => entriesProp)
  const places = untrack(() => placesProp)
  const own = untrack(() => places.find((place) => place.id === placeId)!)
  const index = buildTwinIndex(places)
  const opened = {
    selections: Object.fromEntries(places.map((place) => [place.id, [...place.selected]])),
    modes: [...own.modes],
    pairs: untrack(() => [...pairsProp]),
  }

  let selections = $state.raw<Record<string, number[]>>(opened.selections)
  let modes = $state.raw<EntryInjectionMode[]>(opened.modes)
  let pairs = $state.raw<string[]>(opened.pairs)
  let kept = $state.raw<LorebookImportExport.KeptEntry[]>([])

  let search = $state('')
  let ticked = $state.raw<FilterValue[]>([])
  let sortBy = $state<LorebookImportExport.EntrySort>('lorebook')
  let reversed = $state(false)

  /** The entry read in full. */
  let reading = $state.raw<number | null>(null)
  let comparing = $state.raw<{ row: EntryRef; draft: LorebookImportExport.CompareDraft } | null>(
    null,
  )
  let overlayTrigger = $state.raw<HTMLElement | null>(null)

  const refOf = (i: number): EntryRef => ({ place: own.id, index: i })

  const selected = $derived(selections[own.id])
  const selectedSet = $derived(new Set(selected))
  const ctx = $derived({
    places: places.map((place) => ({
      ...place,
      selected: selections[place.id],
      modes: place.id === own.id ? modes : place.modes,
    })),
    index,
    pairs,
  })
  const twins = $derived(entries.map((_, i) => twinsOf({ places, index, pairs }, refOf(i))))
  /** Marked pairs count here, so a mark can be released again. */
  const comparable = entries.map(
    (_, i) => compareList({ places, index, pairs: [] }, refOf(i)).length > 1,
  )
  const badges = $derived(entries.map((_, i) => badgeFor(ctx, refOf(i))))
  const visible = $derived(
    visibleEntries(
      entries,
      modes,
      selected,
      { search, filter: ticked, sort: sortBy, reversed },
      (i) => twins[i].length > 0,
    ),
  )
  const rows = $derived(visible.map((i) => ({ i, entry: entries[i] })))
  const visibleSelected = $derived(visible.filter((i) => selectedSet.has(i)).length)
  const disabled = $derived(disabledCount(modes, selected))

  const filterActive = $derived(entryFilterActive(ticked))
  const duplicates = $derived(twins.filter((list) => list.length > 0).length)
  const duplicatesOnly = $derived(ticked.includes('duplicates'))
  const duplicatesNote = $derived.by(() => {
    if (!twins.some((list) => list.some((twin) => twin.place !== own.id))) {
      return 'Some entries match each other by name or alias.'
    }
    return mode === 'story'
      ? 'Entries that match one in this story by name or alias start unselected.'
      : 'Entries that match one chosen from another lorebook by name or alias start unselected.'
  })
  const actionScope = $derived(
    visible.length === entries.length
      ? `Actions apply to all ${entries.length} entries`
      : `Actions apply to the ${visible.length} ${visible.length === 1 ? 'entry' : 'entries'} shown`,
  )

  const TYPE_OPTIONS: FilterOption<FilterValue>[] = ENTRY_TYPES.map((type) => ({
    value: type,
    label: type.charAt(0).toUpperCase() + type.slice(1),
  }))
  const MODE_OPTIONS: FilterOption<FilterValue>[] = INJECTION_MODES.map((value) => ({
    value,
    label: INJECTION_MODE_LABELS[value],
  }))
  const filterGroups = $derived<{ label?: string; options: FilterOption<FilterValue>[] }[]>([
    {
      label: 'Selection',
      options: [
        { value: 'selected', label: 'Selected' },
        { value: 'unselected', label: 'Unselected' },
        ...(duplicates > 0 || duplicatesOnly
          ? [{ value: 'duplicates' as const, label: 'Duplicates only' }]
          : []),
      ],
    },
    { label: 'Types', options: TYPE_OPTIONS },
    { label: 'Context Inclusion', options: MODE_OPTIONS },
  ])

  const sameList = <T,>(a: readonly T[], b: readonly T[]) =>
    a.length === b.length && a.every((value, i) => value === b[i])
  const dirty = $derived(
    kept.length > 0 ||
      !sameList(modes, opened.modes) ||
      !sameList(pairs, opened.pairs) ||
      places.some((place) => !sameList(selections[place.id], opened.selections[place.id])),
  )

  function reviewDuplicates() {
    ticked = duplicatesOnly ? [] : ['duplicates']
    search = ''
  }

  function setSelected(next: number[]) {
    selections = { ...selections, [own.id]: next }
  }

  function setMode(i: number, value: EntryInjectionMode) {
    modes = modes.with(i, value)
  }

  function openRow(i: number, trigger: HTMLElement | null) {
    overlayTrigger = trigger
    if (comparable[i]) comparing = { row: refOf(i), draft: openComparison(ctx, refOf(i), kept) }
    else reading = i
  }

  function closeOverlay() {
    reading = null
    comparing = null
  }

  const comparison = $derived(comparing && compare(ctx, comparing.row, comparing.draft, kept))

  function applyComparison() {
    if (!comparison) return
    selections = { ...selections, ...comparison.selections }
    pairs = comparison.pairs
    kept = comparison.kept
    comparing = null
  }

  function confirm() {
    onConfirm({
      selections,
      modes,
      pairs,
      storyCopies: storyCopiesToDisable(kept, selected, modes),
    })
  }
</script>

<!-- "Confirm", not the title's verb, in a wizard: it ends a choice, and "Choose" would read as
     opening a chooser. -->
<ActionModal
  open={true}
  size="2xl"
  keepHeight
  title="{mode === 'story' ? 'Import' : 'Choose'} entries from {own.name}"
  subtitle="{selected.length} of {entries.length} selected{disabled > 0
    ? ` · ${disabled} disabled`
    : ''}"
  action={mode === 'story'
    ? {
        label: 'Import',
        icon: Download,
        disabled: selected.length === 0,
        onConfirm: confirm,
      }
    : { label: 'Confirm', onConfirm: confirm }}
  {onCancel}
  {busy}
  {dirty}
  overlay={comparison ? compareScreen : reading !== null ? fullText : undefined}
  overlayTitle={comparison ? 'Compare duplicates' : undefined}
  overlaySubtitle={comparison
    ? `${comparison.inUse} of ${comparison.lines.length} in use`
    : undefined}
  overlayActions={comparison ? compareActions : undefined}
  {overlayTrigger}
  onOverlayClose={closeOverlay}
>
  {#if duplicates > 0}
    <div
      class="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3"
    >
      <div class="flex min-w-56 flex-1 gap-3">
        <TriangleAlert class="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-500" />
        <div class="space-y-1 text-sm">
          <p class="font-medium text-amber-700 dark:text-amber-500">
            {duplicates} possible {duplicates === 1 ? 'duplicate' : 'duplicates'}
          </p>
          <p class="text-muted-foreground">{duplicatesNote}</p>
        </div>
      </div>
      <Button variant="outline" size="sm" onclick={reviewDuplicates}>
        {duplicatesOnly ? 'Show all' : 'Review'}
      </Button>
    </div>
  {/if}

  <ListTools
    bind:search
    subject="entries"
    filter={{ mode: 'overlapping', groups: filterGroups }}
    bind:ticked
    {filterActive}
    sort={{
      options: [
        { value: 'lorebook', label: 'Lorebook order' },
        { value: 'name', label: 'Name' },
        { value: 'type', label: 'Type' },
      ],
      reversible: true,
    }}
    bind:sortBy
    bind:reversed
    sortActive={sortBy !== 'lorebook' || reversed}
  />

  <ListShowingNotice
    shown={visible.length}
    total={entries.length}
    onClear={filterActive ? () => (ticked = []) : undefined}
  />

  <div class="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
    <p class="text-muted-foreground w-full text-xs">{actionScope}</p>
    <div class="flex items-center gap-3">
      <Checkbox
        id="{uid}-all"
        disabled={visible.length === 0}
        indeterminate={visibleSelected > 0 && visibleSelected < visible.length}
        bind:checked={
          () => visible.length > 0 && visibleSelected === visible.length,
          (checked) => setSelected(visibleToggle(selected, visible, checked === true))
        }
      />
      <label for="{uid}-all" class="cursor-pointer text-sm">Select all</label>
    </div>
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        {#snippet child({ props })}
          <Button
            {...props}
            variant="outline"
            size="sm"
            class="h-8 text-xs"
            disabled={visibleSelected === 0}
          >
            Change inclusion
            <ChevronDown class="size-3.5 opacity-50" />
          </Button>
        {/snippet}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end">
        <DropdownMenu.Group>
          <DropdownMenu.GroupHeading>
            Set {visibleSelected} selected {visibleSelected === 1 ? 'entry' : 'entries'} to
          </DropdownMenu.GroupHeading>
          {#each INJECTION_MODES as value, index (index)}
            <DropdownMenu.Item
              onSelect={() => (modes = setVisibleMode(modes, entries, selected, visible, value))}
            >
              {INJECTION_MODE_LABELS[value]}
            </DropdownMenu.Item>
          {/each}
          <DropdownMenu.Separator />
          <DropdownMenu.Item
            onSelect={() => (modes = setVisibleMode(modes, entries, selected, visible, 'lorebook'))}
          >
            As in lorebook
          </DropdownMenu.Item>
        </DropdownMenu.Group>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  </div>

  <div class="divide-y border-t">
    {#each rows as { i, entry } (i)}
      <LorebookEntryPickerRow
        {entry}
        comparable={comparable[i]}
        badge={badges[i]}
        selected={selectedSet.has(i)}
        mode={modes[i]}
        lorebookMode={entry.injectionMode}
        onToggle={(checked) => setSelected(visibleToggle(selected, [i], checked))}
        onMode={(value) => setMode(i, value)}
        onRead={(trigger) => openRow(i, trigger)}
      />
    {:else}
      <p class="text-muted-foreground py-6 text-center text-sm">
        The search or filter is hiding every entry.
      </p>
    {/each}
  </div>
</ActionModal>

{#snippet fullText()}
  {#if reading !== null}
    {const entry = $derived(entries[reading])}
    <p class="flex items-baseline justify-between gap-3">
      <span class="min-w-0 font-medium wrap-anywhere">{entry.name}</span>
      <span class="text-muted-foreground shrink-0 text-xs">{entry.type}</span>
    </p>
    <div class="min-h-0 flex-1 space-y-3 overflow-y-auto text-sm wrap-anywhere">
      {#if entry.aliases.length > 0}
        <p><span class="text-muted-foreground">Aliases:</span> {entry.aliases.join(', ')}</p>
      {/if}
      {#if entry.keywords.length > 0}
        <p><span class="text-muted-foreground">Keywords:</span> {entry.keywords.join(', ')}</p>
      {/if}
      <p class="whitespace-pre-wrap">{entry.description || 'No description.'}</p>
    </div>
  {/if}
{/snippet}

{#snippet compareScreen()}
  {#if comparing && comparison}
    {const { row, draft } = $derived(comparing)}
    <LorebookCompareList
      {row}
      {ctx}
      lines={comparison.lines}
      onUse={(ref) => (comparing = { row, draft: toggleUse(draft, ref) })}
      onDistinct={(ref) => (comparing = { row, draft: toggleDistinct(draft, row, ref) })}
    />
  {/if}
{/snippet}

{#snippet compareActions()}
  <Button variant="outline" class={PAIR_BUTTON} onclick={closeOverlay}>Cancel</Button>
  <Button class={PAIR_BUTTON} disabled={!comparison?.changed} onclick={applyComparison}>
    Apply
  </Button>
{/snippet}
