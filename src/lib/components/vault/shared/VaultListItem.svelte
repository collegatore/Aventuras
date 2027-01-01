<script lang="ts">
  import { cn } from '#lib/utils/cn.ts'
  import type { Snippet } from 'svelte'

  interface Props {
    title: string
    subtitle?: string
    selected?: boolean
    disabled?: boolean
    onclick?: () => void
    class?: string

    // Slots
    icon?: Snippet
    badges?: Snippet
    end?: Snippet // For right-aligned content like badges
    /** Already added: muted, and pressing it again takes it out. */
    added?: boolean
    /** A button under `end`, apart from pressing the item. */
    action?: Snippet
    /** Keeps the room for `action` in an item that has none yet. */
    reserveAction?: boolean
  }

  let {
    title,
    subtitle,
    selected = false,
    disabled = false,
    added,
    onclick,
    class: className,
    icon,
    badges,
    end,
    action,
    reserveAction = false,
  }: Props = $props()
</script>

<div class="relative">
  <button
    class={cn(
      'group focus-visible:ring-ring relative flex h-full w-full items-center gap-3 rounded-lg border p-3 text-left transition-all focus-visible:ring-2 focus-visible:outline-none',
      selected
        ? 'border-primary bg-primary/5 ring-primary ring-1'
        : 'border-muted bg-card hover:bg-accent hover:text-accent-foreground hover:border-primary/50 shadow-sm',
      reserveAction && 'min-h-18 items-start',
      disabled && 'hover:bg-card hover:border-muted cursor-not-allowed opacity-50',
      // The mouse is still on it after the press, so a hover tint would hide the change.
      added && 'hover:bg-card opacity-50',
      className,
    )}
    {onclick}
    {disabled}
    aria-pressed={added}
    type="button"
  >
    <!-- Icon Slot -->
    {#if icon}
      <div class="flex shrink-0 items-center justify-center self-center">
        {@render icon()}
      </div>
    {/if}

    <!-- Content -->
    <div class="min-w-0 flex-1">
      <div class={cn('flex items-center justify-between gap-2', reserveAction && 'min-h-6')}>
        <h4 class="text-foreground truncate text-sm leading-none font-medium">
          {title}
        </h4>
        {#if end}
          {@render end()}
        {/if}
      </div>

      {#if subtitle}
        <p class="text-muted-foreground mt-1 truncate text-xs">
          {subtitle}
        </p>
      {/if}

      {#if badges}
        <div class="mt-1.5 flex flex-wrap gap-1">
          {@render badges()}
        </div>
      {/if}
    </div>
  </button>

  {#if action}
    <div class="absolute top-9.5 right-3.25">
      {@render action()}
    </div>
  {/if}
</div>
