<!--
  A list's search field with its filter and sort menus, on one row at every width.
  ADR(list-filters-exclusive-or-overlapping): menus on a phone too, not sheets.
-->
<script lang="ts" generics="V extends string, S extends string">
  import { ArrowUpDown, Search } from '@lucide/svelte'
  import FilterButton from '#lib/components/ui/filter-button.svelte'
  import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.ts'
  import { Input } from '#lib/components/ui/input/index.ts'
  import type { FilterOption, ListFilter, ListSort } from './listTools'

  interface Props {
    search: string
    /** What is searched, in lower case: "entries". */
    subject: string
    filter: ListFilter<V>
    ticked: V[]
    /** The filter differs from its default. */
    filterActive: boolean
    sort: ListSort<S>
    sortBy: S
    reversed: boolean
    /** The sort differs from its default. */
    sortActive: boolean
  }

  let {
    search = $bindable(),
    subject,
    filter,
    ticked = $bindable(),
    filterActive,
    sort,
    sortBy = $bindable(),
    reversed = $bindable(),
    sortActive,
  }: Props = $props()

  const MENU = 'max-h-(--bits-dropdown-menu-content-available-height) w-64 overflow-y-auto'

  function toggle(value: V, on: boolean) {
    ticked = on ? [...ticked, value] : ticked.filter((v) => v !== value)
  }

  function chooseSort(value: string) {
    const option = sort.options.find((o) => o.value === value)
    if (option) sortBy = option.value
  }
</script>

{#snippet tick(option: FilterOption<V>, count?: number)}
  <DropdownMenu.CheckboxItem
    bind:checked={() => ticked.includes(option.value), (on) => toggle(option.value, on)}
    closeOnSelect={false}
  >
    <span class="flex-1">{option.label}</span>
    {#if count !== undefined}
      <span class="text-muted-foreground pl-3">{count}</span>
    {/if}
  </DropdownMenu.CheckboxItem>
{/snippet}

<div class="flex items-center gap-2">
  <div class="min-w-0 flex-1">
    <Input
      bind:value={search}
      leftIcon={Search}
      class="h-10"
      type="search"
      aria-label="Search {subject}"
      placeholder="Search {subject}"
    />
  </div>

  <DropdownMenu.Root>
    <DropdownMenu.Trigger>
      {#snippet child({ props })}
        <FilterButton {...props} class="size-10 shrink-0" active={filterActive} label="Filter" />
      {/snippet}
    </DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" class={MENU}>
      {#if filter.mode === 'exclusive'}
        {#if filter.presets}
          {#each filter.presets as preset (preset.label)}
            <DropdownMenu.Item
              class="pl-8"
              closeOnSelect={false}
              onSelect={() => (ticked = [...preset.values])}
            >
              {preset.label}
            </DropdownMenu.Item>
          {/each}
          <DropdownMenu.Separator />
        {/if}
        {#each filter.options as option (option.value)}
          {@render tick(option, option.count)}
        {/each}
      {:else}
        {#each filter.groups as group, i (i)}
          {#if i > 0}<DropdownMenu.Separator />{/if}
          <DropdownMenu.Group>
            {#if group.label}
              <DropdownMenu.GroupHeading>{group.label}</DropdownMenu.GroupHeading>
            {/if}
            {#each group.options as option (option.value)}
              {@render tick(option)}
            {/each}
          </DropdownMenu.Group>
        {/each}
      {/if}
    </DropdownMenu.Content>
  </DropdownMenu.Root>

  <DropdownMenu.Root>
    <DropdownMenu.Trigger>
      {#snippet child({ props })}
        <FilterButton
          {...props}
          class="size-10 shrink-0"
          icon={ArrowUpDown}
          active={sortActive}
          label="Sort"
        />
      {/snippet}
    </DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" class={MENU}>
      <DropdownMenu.RadioGroup bind:value={() => sortBy, chooseSort}>
        {#each sort.options as option (option.value)}
          <DropdownMenu.RadioItem value={option.value} closeOnSelect={false}>
            <span class="flex flex-col">
              <span>{option.label}</span>
              {#if option.hint}
                <span class="text-muted-foreground text-xs">{option.hint}</span>
              {/if}
            </span>
          </DropdownMenu.RadioItem>
        {/each}
      </DropdownMenu.RadioGroup>
      {#if sort.reversible}
        <DropdownMenu.Separator />
        <DropdownMenu.CheckboxItem bind:checked={reversed} closeOnSelect={false}>
          Reversed
        </DropdownMenu.CheckboxItem>
      {/if}
    </DropdownMenu.Content>
  </DropdownMenu.Root>
</div>
