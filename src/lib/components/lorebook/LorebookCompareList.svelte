<!-- The body of the picker's Compare screen: a row's entry, then each possible duplicate of it. -->
<script lang="ts">
  import { Check, ChevronDown } from '@lucide/svelte'
  import type { EntryInjectionMode } from '#lib/types/index.ts'
  import { LorebookImportExport } from '#lib/services/lorebookImportExport/index.ts'
  import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.ts'
  import { Button } from '#lib/components/ui/button/index.ts'
  import { Toggle } from '#lib/components/ui/toggle/index.ts'
  import { cn } from '#lib/utils/cn.ts'

  const { INJECTION_MODES, INJECTION_MODE_LABELS, entryAt, matchReason, placeOf, refKey, sameRef } =
    LorebookImportExport

  type EntryRef = LorebookImportExport.EntryRef
  type PairMark = LorebookImportExport.PairMark

  interface Props {
    row: EntryRef
    ctx: LorebookImportExport.TwinContext
    lines: readonly LorebookImportExport.CompareLine[]
    onUse: (ref: EntryRef) => void
    onMark: (ref: EntryRef, mark: PairMark) => void
    onMode: (ref: EntryRef, mode: EntryInjectionMode) => void
  }

  let { row, ctx, lines, onUse, onMark, onMode }: Props = $props()

  const MARKS: { value: PairMark; label: string }[] = [
    { value: 'distinct', label: 'Not a duplicate' },
    { value: 'accepted', label: 'Accepted' },
  ]
  const SELECTOR =
    'h-9 min-w-0 px-2 text-xs sm:min-w-36 data-[state=on]:border-primary data-[state=on]:bg-primary/15 data-[state=on]:text-foreground'

  let expanded = $state.raw<string[]>([])

  function toggleText(key: string) {
    expanded = expanded.includes(key)
      ? expanded.filter((other) => other !== key)
      : [...expanded, key]
  }
</script>

<div class="divide-y">
  {#each lines as line (refKey(line.ref))}
    {const key = $derived(refKey(line.ref))}
    {const entry = $derived(entryAt(ctx, line.ref))}
    {const place = $derived(placeOf(ctx, line.ref))}
    {const own = $derived(sameRef(line.ref, row))}
    {const open = $derived(expanded.includes(key))}
    <section class="space-y-2 py-4 first:pt-0 last:pb-0" aria-label="{entry.name}, {place.name}">
      <div class="space-y-1 text-xs wrap-anywhere">
        <p class="flex items-baseline justify-between gap-3">
          <span class="min-w-0 text-sm font-medium">{entry.name}</span>
          <span class="text-muted-foreground shrink-0">{entry.type}</span>
        </p>
        <p><span class="text-muted-foreground">From:</span> {place.name}</p>
        <p>{own ? 'This entry' : matchReason(ctx, row, line.ref)}</p>
        <p>
          <span class="text-muted-foreground">Import status:</span>
          <span class={cn(line.changes && 'font-medium')}>{line.outcome}</span>
        </p>
        <p>
          <span class="text-muted-foreground">Context inclusion:</span>
          {#if place.kind === 'lorebook'}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger>
                {#snippet child({ props })}
                  <Button
                    {...props}
                    variant="link"
                    size="sm"
                    class="h-auto gap-1 p-0 text-xs"
                    disabled={!line.selected}
                    aria-label="Context inclusion of {entry.name}: {INJECTION_MODE_LABELS[
                      line.mode
                    ]}"
                  >
                    {INJECTION_MODE_LABELS[line.mode]}
                    <ChevronDown class="size-3" />
                  </Button>
                {/snippet}
              </DropdownMenu.Trigger>
              <DropdownMenu.Content align="start">
                <DropdownMenu.RadioGroup
                  bind:value={
                    () => line.mode, (value) => onMode(line.ref, value as EntryInjectionMode)
                  }
                >
                  {#each INJECTION_MODES as option, i (i)}
                    <DropdownMenu.RadioItem value={option}>
                      {INJECTION_MODE_LABELS[option]}
                    </DropdownMenu.RadioItem>
                  {/each}
                </DropdownMenu.RadioGroup>
              </DropdownMenu.Content>
            </DropdownMenu.Root>
          {:else}
            {INJECTION_MODE_LABELS[line.mode]}
          {/if}
        </p>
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
          class={cn(SELECTOR, 'col-span-2')}
          disabled={line.blocked !== null}
          bind:pressed={() => line.used, () => onUse(line.ref)}
        >
          {#if line.used}<Check />{/if}
          Use this one
        </Toggle>
        {#if !own}
          {#each MARKS as { value, label } (value)}
            <Toggle
              variant="outline"
              class={SELECTOR}
              disabled={line.mark !== null && line.mark !== value}
              bind:pressed={() => line.mark === value, () => onMark(line.ref, value)}
            >
              {#if line.mark === value}<Check />{/if}
              {label}
            </Toggle>
          {/each}
        {/if}
      </div>
      {#if line.blocked === 'card'}
        <p class="text-muted-foreground text-xs">The card's copy is always imported.</p>
      {/if}
    </section>
  {/each}
</div>
