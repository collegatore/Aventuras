<!-- The body of the picker's Compare screen: a row's entry, then each possible duplicate of it. -->
<script lang="ts">
  import { Check } from '@lucide/svelte'
  import { LorebookImportExport } from '#lib/services/lorebookImportExport/index.ts'
  import { Button } from '#lib/components/ui/button/index.ts'
  import { Toggle } from '#lib/components/ui/toggle/index.ts'
  import { cn } from '#lib/utils/cn.ts'

  const { INJECTION_MODE_LABELS, entryAt, matchReason, placeName, placeOf, sameRef } =
    LorebookImportExport

  type EntryRef = LorebookImportExport.EntryRef

  interface Props {
    row: EntryRef
    ctx: LorebookImportExport.TwinContext
    lines: readonly LorebookImportExport.CompareLine[]
    onUse: (ref: EntryRef) => void
    onDistinct: (ref: EntryRef) => void
  }

  let { row, ctx, lines, onUse, onDistinct }: Props = $props()

  const keyOf = (ref: EntryRef) => `${ref.place}#${ref.index}`
  let expanded = $state.raw<string[]>([])

  function toggleText(key: string) {
    expanded = expanded.includes(key)
      ? expanded.filter((other) => other !== key)
      : [...expanded, key]
  }

  function where(ref: EntryRef): string {
    if (sameRef(ref, row)) return 'This entry'
    const name = placeName(ctx, ref, row.place)
    return ref.place === row.place ? `${name}, #${ref.index + 1}` : name
  }

  const SELECTOR =
    'h-9 min-w-0 px-2 text-xs data-[state=on]:border-primary data-[state=on]:bg-primary/15 data-[state=on]:text-foreground'
</script>

<div class="divide-y">
  {#each lines as line (keyOf(line.ref))}
    {const key = $derived(keyOf(line.ref))}
    {const entry = $derived(entryAt(ctx, line.ref))}
    {const own = $derived(sameRef(line.ref, row))}
    {const open = $derived(expanded.includes(key))}
    <section
      class="space-y-2 py-4 first:pt-0 last:pb-0"
      aria-label="{entry.name}, {where(line.ref)}"
    >
      <div class="space-y-1">
        <p class="flex items-baseline justify-between gap-3">
          <span class="min-w-0 text-sm font-medium wrap-anywhere">{entry.name}</span>
          <span class="text-muted-foreground shrink-0 text-xs">{entry.type}</span>
        </p>
        <p class="text-muted-foreground text-xs wrap-anywhere">
          {where(line.ref)} · {INJECTION_MODE_LABELS[placeOf(ctx, line.ref).modes[line.ref.index]]}
        </p>
        {#if !own}
          <p class="text-muted-foreground text-xs wrap-anywhere">
            {matchReason(ctx, row, line.ref)}
          </p>
        {/if}
      </div>

      {#if open}
        <div class="space-y-2 text-sm wrap-anywhere">
          {#if entry.aliases.length > 0}
            <p><span class="text-muted-foreground">Aliases:</span> {entry.aliases.join(', ')}</p>
          {/if}
          {#if entry.keywords.length > 0}
            <p><span class="text-muted-foreground">Keywords:</span> {entry.keywords.join(', ')}</p>
          {/if}
          <p class="whitespace-pre-wrap">{entry.description || 'No description.'}</p>
        </div>
      {:else if entry.description}
        <p class="text-muted-foreground line-clamp-3 text-sm wrap-anywhere">{entry.description}</p>
      {/if}
      <Button
        variant="link"
        size="sm"
        class="h-auto p-0 text-xs"
        aria-expanded={open}
        onclick={() => toggleText(key)}
      >
        {open ? 'Show less' : 'Show full text'}
      </Button>

      <div class="grid grid-cols-2 gap-2 sm:flex">
        <Toggle
          variant="outline"
          class={cn(SELECTOR, 'sm:min-w-36')}
          disabled={line.blocked !== null}
          bind:pressed={() => line.used, () => onUse(line.ref)}
        >
          {#if line.used}<Check />{/if}
          Use this one
        </Toggle>
        {#if !own}
          <Toggle
            variant="outline"
            class={cn(SELECTOR, 'sm:min-w-36')}
            bind:pressed={() => line.distinct, () => onDistinct(line.ref)}
          >
            {#if line.distinct}<Check />{/if}
            Not a duplicate
          </Toggle>
        {/if}
      </div>

      <p
        class={cn(
          'text-xs',
          line.changes ? 'text-foreground font-medium' : 'text-muted-foreground',
        )}
      >
        {line.outcome}{line.blocked === 'card' ? ". The card's copy is always imported." : ''}
      </p>
    </section>
  {/each}
</div>
