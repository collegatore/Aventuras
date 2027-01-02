<script lang="ts">
  import type { LorebookImportExport } from '#lib/services/lorebookImportExport/index.ts'
  import { MapPin, Sparkles, Loader2, AlertCircle, Archive, BookOpen } from '@lucide/svelte'
  import * as Card from '#lib/components/ui/card/index.ts'
  import * as Alert from '#lib/components/ui/alert/index.ts'
  import { Button } from '#lib/components/ui/button/index.ts'
  import { Textarea } from '#lib/components/ui/textarea/index.ts'
  import { Label } from '#lib/components/ui/label/index.ts'
  import { Badge } from '#lib/components/ui/badge/index.ts'
  import { ScrollArea } from '#lib/components/ui/scroll-area/index.ts'
  import LorebookEntryPicker, {
    type PickedEntries,
  } from '#lib/components/lorebook/LorebookEntryPicker.svelte'
  import {
    choiceSummaries,
    lorebookPlaces,
    selectedEntries,
  } from '#lib/stores/wizard/lorebookItems.ts'
  import UniversalVaultBrowser from '#lib/components/vault/UniversalVaultBrowser.svelte'
  import type { ExpandedSetting } from '#lib/services/ai/sdk/index.ts'
  import type { VaultLorebook } from '#lib/types/index.ts'
  import type { ImportedLorebookItem } from '../wizardTypes'
  import ImportedLorebookRow from '../ImportedLorebookRow.svelte'

  interface Props {
    settingSeed: string
    expandedSetting: ExpandedSetting | null
    isExpandingSetting: boolean
    settingError: string | null
    importedLorebooks: ImportedLorebookItem[]
    resolvedDuplicates: LorebookImportExport.Resolutions
    onChooseEntries: (picked: PickedEntries) => void
    onSettingSeedChange: (v: string) => void
    onUseAsIs: () => void
    onExpandSetting: () => void
    onSelectLorebookFromVault: (lorebook: VaultLorebook) => void
    onRemoveLorebook: (id: string) => void
    onToggleLorebookExpanded: (id: string) => void
  }

  let {
    settingSeed,
    expandedSetting,
    isExpandingSetting,
    settingError,
    importedLorebooks,
    resolvedDuplicates,
    onChooseEntries,
    onSettingSeedChange,
    onUseAsIs,
    onExpandSetting,
    onSelectLorebookFromVault,
    onRemoveLorebook,
    onToggleLorebookExpanded,
  }: Props = $props()

  let showVaultBrowser = $state(false)

  const importedEntries = $derived(selectedEntries(importedLorebooks))
  const summaries = $derived(choiceSummaries(importedLorebooks, resolvedDuplicates))

  let choosingId = $state<string | null>(null)
  const choosing = $derived(importedLorebooks.find((lb) => lb.id === choosingId))
  let rows = $state<Record<string, ImportedLorebookRow | null>>({})
  const addedFromVault = $derived(importedLorebooks.filter((lb) => lb.vaultId))
  const reviews = $derived(
    Object.fromEntries(addedFromVault.map((lb) => [lb.vaultId, !!summaries[lb.id].duplicates])),
  )

  const byVaultId = (vaultId: string) => importedLorebooks.find((lb) => lb.vaultId === vaultId)

  function review(vaultId: string) {
    const lorebook = byVaultId(vaultId)
    if (lorebook) rows[lorebook.id]?.reveal()
  }

  function deselect(vaultId: string) {
    const lorebook = byVaultId(vaultId)
    if (lorebook) onRemoveLorebook(lorebook.id)
  }
</script>

<div class="space-y-5">
  <p class="text-muted-foreground">Describe or refine the world setting and add lorebooks.</p>

  <!-- Setting Seed -->
  <div class="space-y-2">
    <div class="flex items-center gap-2">
      <MapPin class="h-4 w-4" />
      <Label for="setting-seed">World Setting</Label>
    </div>
    <Textarea
      id="setting-seed"
      placeholder="Describe the world and setting for your story..."
      value={settingSeed}
      oninput={(e) => onSettingSeedChange(e.currentTarget.value)}
      rows={4}
    />
    <div class="flex gap-2">
      <Button variant="secondary" size="sm" onclick={onUseAsIs} disabled={!settingSeed.trim()}>
        Use as-is
      </Button>
      <Button
        variant="default"
        size="sm"
        onclick={onExpandSetting}
        disabled={!settingSeed.trim() || isExpandingSetting}
      >
        {#if isExpandingSetting}
          <Loader2 class="mr-1 h-3 w-3 animate-spin" />
          Expanding...
        {:else}
          <Sparkles class="mr-1 h-3 w-3" />
          Expand with AI
        {/if}
      </Button>
    </div>
  </div>

  {#if settingError}
    <Alert.Root variant="destructive">
      <AlertCircle class="h-4 w-4" />
      <Alert.Description>{settingError}</Alert.Description>
    </Alert.Root>
  {/if}

  <!-- Expanded Setting Preview -->
  {#if expandedSetting}
    <Card.Root class="border-primary/20 bg-primary/5">
      <Card.Content class="p-4">
        <h5 class="mb-1 text-sm font-medium">{expandedSetting.name}</h5>
        <p class="text-muted-foreground text-sm">{expandedSetting.description}</p>
        {#if expandedSetting.themes.length > 0}
          <div class="mt-2 flex flex-wrap gap-1">
            {#each expandedSetting.themes as theme, i (i)}
              <Badge variant="outline" class="text-xs">{theme}</Badge>
            {/each}
          </div>
        {/if}
      </Card.Content>
    </Card.Root>
  {/if}

  <!-- Lorebooks Section -->
  <div class="space-y-3">
    <div class="flex items-center justify-between">
      <h4 class="flex items-center gap-2 text-sm font-medium">
        <BookOpen class="h-4 w-4" />
        Lorebooks
        {#if importedLorebooks.length > 0}
          <Badge variant="secondary" class="text-xs">
            {importedEntries.length} entries
          </Badge>
        {/if}
      </h4>
      <Button variant="outline" size="sm" onclick={() => (showVaultBrowser = !showVaultBrowser)}>
        <Archive class="mr-1 h-3 w-3" />
        {showVaultBrowser ? 'Hide Vault' : 'Add from Vault'}
      </Button>
    </div>

    {#if showVaultBrowser}
      <Card.Root>
        <Card.Content class="p-3">
          <UniversalVaultBrowser
            type="lorebook"
            onSelect={(item) => {
              onSelectLorebookFromVault(item as VaultLorebook)
              showVaultBrowser = false
            }}
            disabledIds={addedFromVault.map((lb) => lb.vaultId!)}
            {reviews}
            onReview={review}
            onDeselect={deselect}
          />
        </Card.Content>
      </Card.Root>
    {/if}

    <!-- Imported Lorebooks List -->
    {#if importedLorebooks.length > 0}
      <ScrollArea class="max-h-[200px]">
        <div class="space-y-2 pr-2">
          {#each importedLorebooks as lorebook (lorebook.id)}
            <ImportedLorebookRow
              bind:this={rows[lorebook.id]}
              {lorebook}
              summary={summaries[lorebook.id]}
              onToggleExpanded={() => onToggleLorebookExpanded(lorebook.id)}
              onChoose={() => (choosingId = lorebook.id)}
              onRemove={() => onRemoveLorebook(lorebook.id)}
            />
          {/each}
        </div>
      </ScrollArea>
    {/if}
  </div>
</div>

{#if choosing}
  <LorebookEntryPicker
    mode="wizard"
    placeId={choosing.id}
    entries={choosing.entries}
    places={lorebookPlaces(importedLorebooks)}
    resolved={resolvedDuplicates}
    onConfirm={(picked) => {
      onChooseEntries(picked)
      choosingId = null
    }}
    onCancel={() => (choosingId = null)}
  />
{/if}
