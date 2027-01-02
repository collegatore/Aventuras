<script lang="ts">
  import type { EntryInjectionMode } from '#lib/types/index.ts'
  import { LorebookImportExport } from '#lib/services/lorebookImportExport/index.ts'
  import { cn } from '#lib/utils/cn.ts'
  import * as Select from '#lib/components/ui/select/index.ts'
  import { Badge } from '#lib/components/ui/badge/index.ts'
  import { Button } from '#lib/components/ui/button/index.ts'
  import { Checkbox } from '#lib/components/ui/checkbox/index.ts'

  const { INJECTION_MODES, INJECTION_MODE_LABELS } = LorebookImportExport

  interface Props {
    entry: LorebookImportExport.PlaceEntry
    /** Whether it has possible duplicates to compare with, and any of them is unresolved. */
    duplicate: 'flagged' | 'resolved' | null
    selected: boolean
    mode: EntryInjectionMode
    lorebookMode: EntryInjectionMode
    onToggle: (selected: boolean) => void
    onMode: (mode: EntryInjectionMode) => void
    onRead: (trigger: HTMLElement | null) => void
  }

  let { entry, duplicate, selected, mode, lorebookMode, onToggle, onMode, onRead }: Props = $props()

  const uid = $props.id()
  let trigger = $state<HTMLButtonElement | null>(null)
</script>

<div class="flex gap-3 py-3">
  <Checkbox
    id="{uid}-pick"
    class="mt-0.5"
    bind:checked={() => selected, (checked) => onToggle(checked === true)}
  />
  <div class="min-w-0 flex-1 space-y-2">
    <label for="{uid}-pick" class="block cursor-pointer space-y-1">
      <span class="flex items-baseline justify-between gap-3">
        <span class="min-w-0 text-sm font-medium wrap-anywhere">{entry.name}</span>
        <span class="text-muted-foreground shrink-0 text-xs">{entry.type}</span>
      </span>
      {#if duplicate}
        <span class="flex flex-wrap gap-1.5">
          <Badge
            variant="outline"
            class={cn(
              'font-normal',
              duplicate === 'flagged'
                ? 'border-amber-500/50 text-amber-700 dark:text-amber-500'
                : 'text-muted-foreground',
            )}
          >
            Possible duplicate
          </Badge>
          {#if duplicate === 'resolved'}
            <Badge variant="outline" class="text-muted-foreground font-normal">Resolved</Badge>
          {/if}
        </span>
      {/if}
    </label>
    {#if entry.description}
      <p class="text-muted-foreground line-clamp-3 text-sm wrap-anywhere">{entry.description}</p>
    {/if}
    <div class="grid grid-cols-2 gap-2 sm:flex sm:justify-between">
      <Select.Root
        type="single"
        disabled={!selected}
        bind:value={() => mode, (value) => onMode(value as EntryInjectionMode)}
      >
        <Select.Trigger
          class="h-8 w-full min-w-0 text-xs sm:w-40"
          aria-label="Context Inclusion of {entry.name}"
        >
          <span>
            {INJECTION_MODE_LABELS[mode]}{#if mode !== lorebookMode}<span
                class="text-amber-500"
                title="Changed from the lorebook's setting"
              >
                &nbsp;*
              </span>{/if}
          </span>
        </Select.Trigger>
        <Select.Content>
          {#each INJECTION_MODES as option, i (i)}
            <Select.Item value={option}>
              {INJECTION_MODE_LABELS[option]}{option === lorebookMode ? ' (lorebook)' : ''}
            </Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>

      <Button
        variant="outline"
        size="sm"
        class="h-8 text-xs"
        bind:ref={trigger}
        onclick={() => onRead(trigger)}
      >
        {duplicate ? 'Compare' : 'Show full text'}
      </Button>
    </div>
  </div>
</div>
