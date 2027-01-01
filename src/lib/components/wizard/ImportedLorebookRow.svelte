<script lang="ts">
  import { AlertCircle, ChevronRight, ListChecks, Loader2, X } from '@lucide/svelte'
  import type { ChoiceSummary } from '#lib/stores/wizard/lorebookItems.ts'
  import { selectedEntries } from '#lib/stores/wizard/lorebookItems.ts'
  import type { EntryType } from '#lib/types/index.ts'
  import { cn } from '#lib/utils/cn.ts'
  import * as Alert from '#lib/components/ui/alert/index.ts'
  import * as Card from '#lib/components/ui/card/index.ts'
  import * as Collapsible from '#lib/components/ui/collapsible/index.ts'
  import { Badge } from '#lib/components/ui/badge/index.ts'
  import { Button, buttonVariants } from '#lib/components/ui/button/index.ts'
  import { Progress } from '#lib/components/ui/progress/index.ts'
  import type { ImportedLorebookItem } from './wizardTypes'
  import { getTypeColor, getTypeCounts } from './wizardTypes'

  interface Props {
    lorebook: ImportedLorebookItem
    summary: ChoiceSummary
    onToggleExpanded: () => void
    onChoose: () => void
    onRemove: () => void
  }

  let { lorebook, summary, onToggleExpanded, onChoose, onRemove }: Props = $props()

  const HIGHLIGHT_MS = 1500

  let row = $state<HTMLElement | null>(null)
  let highlighted = $state(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  const types = $derived.by(() => {
    const selected = getTypeCounts(selectedEntries([lorebook]))
    return Object.entries(getTypeCounts(lorebook.entries))
      .filter(([, total]) => total > 0)
      .map(([type, total]) => ({ type: type as EntryType, total, selected: selected[type] }))
  })
  // Duplicates need the room, and the chips repeat the types.
  const typeList = $derived(
    lorebook.expanded || summary.duplicates
      ? null
      : types
          .filter(({ selected }) => selected > 0)
          .map(({ type, selected }) => `${selected} ${type}`)
          .join(', '),
  )
  const details = $derived(
    [summary.disabled, typeList]
      .filter(Boolean)
      .map((text) => `· ${text}`)
      .join(' '),
  )

  /** Scrolls to this lorebook and marks it for a moment. */
  export function reveal() {
    row?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    row?.focus({ preventScroll: true })
    highlighted = true
    clearTimeout(timer)
    timer = setTimeout(() => (highlighted = false), HIGHLIGHT_MS)
  }

  $effect(() => () => clearTimeout(timer))
</script>

<div bind:this={row} tabindex="-1" class="min-w-0 outline-none">
  <Collapsible.Root open={lorebook.expanded} onOpenChange={onToggleExpanded}>
    <Card.Root
      class={cn(
        'border-muted-foreground/20 bg-muted/10 overflow-hidden transition-all duration-300',
        lorebook.isLoading && 'animate-pulse',
        highlighted && 'border-primary ring-primary ring-1',
      )}
    >
      <div class="flex items-center gap-2 p-2">
        <Collapsible.Trigger
          class={cn(
            buttonVariants({ variant: 'ghost', size: 'icon' }),
            'text-muted-foreground hover:text-foreground h-8 w-8 shrink-0 p-0',
          )}
          disabled={lorebook.isLoading}
          aria-label={lorebook.expanded ? 'Hide details' : 'Show details'}
        >
          <ChevronRight
            class={cn(
              'h-4 w-4 transition-transform duration-200',
              lorebook.expanded && 'rotate-90',
            )}
          />
        </Collapsible.Trigger>

        {#if lorebook.isLoading}
          <Loader2 class="text-primary h-4 w-4 shrink-0 animate-spin" />
        {/if}

        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <span class="truncate text-sm font-medium">
              {lorebook.filename.replace(' (from Vault)', '')}
            </span>
            {#if lorebook.result.warnings.length > 0 && !lorebook.isLoading}
              <Badge
                variant="outline"
                class="h-5 shrink-0 border-amber-500/50 px-1 py-0 text-[10px] text-amber-600 dark:text-amber-500"
              >
                {lorebook.result.warnings.length} Warnings
              </Badge>
            {/if}
            {#if !lorebook.isLoading}
              <div class="ml-auto flex shrink-0">
                <!-- ADR(entries-from-aventuras-lorebooks): the card's own lorebook imports whole. -->
                {#if lorebook.source !== 'card'}
                  <Button
                    icon={ListChecks}
                    variant="ghost"
                    size="icon"
                    class={cn(
                      'h-8 w-8',
                      summary.duplicates
                        ? 'text-amber-700 hover:text-amber-700 dark:text-amber-500 dark:hover:text-amber-500'
                        : 'text-foreground',
                    )}
                    onclick={onChoose}
                    title="Choose entries"
                  />
                {/if}
                <Button
                  icon={X}
                  variant="ghost"
                  size="icon"
                  class="text-muted-foreground hover:text-destructive h-8 w-8"
                  onclick={onRemove}
                  title="Remove"
                />
              </div>
            {/if}
          </div>

          {#if lorebook.isLoading}
            <div class="space-y-1.5">
              <p class="text-muted-foreground flex justify-between text-xs">
                <span>{lorebook.loadingMessage || 'Processing...'}</span>
                {#if lorebook.classificationProgress}
                  <span>
                    {Math.round(
                      (lorebook.classificationProgress.current /
                        lorebook.classificationProgress.total) *
                        100,
                    )}%
                  </span>
                {/if}
              </p>
              {#if lorebook.classificationProgress}
                <Progress
                  value={(lorebook.classificationProgress.current /
                    lorebook.classificationProgress.total) *
                    100}
                  class="h-1.5"
                />
              {/if}
            </div>
          {:else}
            <p class="text-muted-foreground truncate text-xs">
              {summary.count}
              {#if summary.duplicates}
                · <span class="text-amber-700 dark:text-amber-500">{summary.duplicates}</span>
              {/if}
              {details}
            </p>
          {/if}
        </div>
      </div>

      <Collapsible.Content>
        <div class="bg-muted/30 space-y-3 border-t p-3">
          <div class="space-y-2">
            {#if types.some(({ selected, total }) => selected < total)}
              <p class="text-muted-foreground text-xs">Selected by type</p>
            {/if}
            <div class="flex flex-wrap gap-2">
              {#each types as { type, selected, total } (type)}
                <Badge variant="outline" class="bg-background/50 gap-2 px-2.5 font-normal">
                  <span class={cn('shrink-0', getTypeColor(type))}>●</span>
                  <span class="capitalize">{type}</span>
                  <span class="text-muted-foreground">
                    {selected < total ? `${selected} of ${total}` : total}
                  </span>
                </Badge>
              {/each}
            </div>
          </div>

          {#if lorebook.result.warnings.length > 0}
            <Alert.Root variant="destructive" class="py-2">
              <AlertCircle class="h-4 w-4" />
              <Alert.Description class="text-xs">
                {lorebook.result.warnings.length} warning(s) occurred during import.
                <ul class="mt-1 list-inside list-disc">
                  {#each lorebook.result.warnings.slice(0, 3) as warning, i (i)}
                    <li>{warning}</li>
                  {/each}
                </ul>
              </Alert.Description>
            </Alert.Root>
          {/if}
        </div>
      </Collapsible.Content>
    </Card.Root>
  </Collapsible.Root>
</div>
