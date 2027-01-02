<script lang="ts">
  import type { LorebookImportExport } from '#lib/services/lorebookImportExport/index.ts'
  import { AlertCircle, Archive, BookOpen } from '@lucide/svelte'
  import LorebookEntryPicker, {
    type PickedEntries,
  } from '#lib/components/lorebook/LorebookEntryPicker.svelte'
  import {
    choiceSummaries,
    lorebookPlaces,
    selectedEntries,
  } from '#lib/stores/wizard/lorebookItems.ts'
  import UniversalVaultBrowser from '#lib/components/vault/UniversalVaultBrowser.svelte'
  import type { VaultLorebook } from '#lib/types/index.ts'
  import type { ImportedLorebookItem } from '../wizardTypes'
  import { getTypeCounts } from '../wizardTypes'
  import ImportedLorebookRow from '../ImportedLorebookRow.svelte'

  import * as Card from '#lib/components/ui/card/index.ts'
  import * as Alert from '#lib/components/ui/alert/index.ts'
  import { Button } from '#lib/components/ui/button/index.ts'
  import { Badge } from '#lib/components/ui/badge/index.ts'

  interface Props {
    importedLorebooks: ImportedLorebookItem[]
    resolvedDuplicates: LorebookImportExport.Resolutions
    onChooseEntries: (picked: PickedEntries) => void
    importError: string | null
    onSelectFromVault: (lorebook: VaultLorebook) => void
    onRemoveLorebook: (id: string) => void
    onToggleExpanded: (id: string) => void
    onClearAll: () => void
    onNavigateToVault: () => void
  }

  let {
    importedLorebooks,
    resolvedDuplicates,
    onChooseEntries,
    importError,
    onSelectFromVault,
    onRemoveLorebook,
    onToggleExpanded,
    onClearAll,
    onNavigateToVault,
  }: Props = $props()

  // Combined summary for display
  const importedEntries = $derived(selectedEntries(importedLorebooks))
  const summaries = $derived(choiceSummaries(importedLorebooks, resolvedDuplicates))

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

  let choosingId = $state<string | null>(null)
  const choosing = $derived(importedLorebooks.find((lb) => lb.id === choosingId))

  const importSummary = $derived.by(() => {
    if (importedLorebooks.length === 0) return null
    const entries = importedEntries
    return {
      total: entries.length,
      withContent: entries.filter((e) => e.description?.trim()).length,
      byType: getTypeCounts(entries),
    }
  })
</script>

<!-- Header Section -->
<div class="mb-4 space-y-1">
  <div class="flex items-center gap-2">
    <div class="bg-primary/10 flex h-8 w-8 items-center justify-center rounded-md">
      <Archive class="text-primary h-4 w-4" />
    </div>
    <h3 class="text-lg font-medium">Vault Lorebooks</h3>
  </div>
  <p class="text-muted-foreground text-sm">
    Select lorebooks from your vault to populate your world with characters, locations, and lore.
  </p>
</div>

<!-- Vault Browser -->
<div class="space-y-1">
  <div class="flex items-center justify-between pb-1">
    <h4 class="text-muted-foreground flex items-center gap-2 text-sm font-medium">
      <BookOpen class="h-4 w-4" />
      Available in Vault
    </h4>
    <Button variant="link" size="sm" class="h-auto p-0 text-xs" onclick={onNavigateToVault}>
      Manage Vault
    </Button>
  </div>

  <UniversalVaultBrowser
    type="lorebook"
    onSelect={onSelectFromVault}
    {onNavigateToVault}
    disabledIds={addedFromVault.map((lb) => lb.vaultId!)}
    {reviews}
    onReview={review}
    onDeselect={deselect}
  />
</div>

{#if importError}
  <Alert.Root variant="destructive">
    <AlertCircle class="h-4 w-4" />
    <Alert.Title>Error</Alert.Title>
    <Alert.Description>{importError}</Alert.Description>
  </Alert.Root>
{/if}

<!-- Selected Lorebooks List -->
{#if importedLorebooks.length > 0}
  <div class="relative py-4">
    <div class="absolute inset-0 flex items-center" aria-hidden="true">
      <div class="w-full border-t"></div>
    </div>
    <div class="relative flex justify-center text-xs uppercase">
      <span class="bg-background text-muted-foreground px-2">Selected Items</span>
    </div>
  </div>

  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <h3 class="text-foreground text-sm font-medium">
        Imported Lorebooks ({importedLorebooks.length})
      </h3>
      {#if importedLorebooks.length > 1}
        <Button
          variant="ghost"
          size="sm"
          onclick={onClearAll}
          class="text-muted-foreground hover:text-destructive h-8"
        >
          Clear All
        </Button>
      {/if}
    </div>

    <div class="grid gap-3">
      {#each importedLorebooks as lorebook (lorebook.id)}
        <ImportedLorebookRow
          bind:this={rows[lorebook.id]}
          {lorebook}
          summary={summaries[lorebook.id]}
          onToggleExpanded={() => onToggleExpanded(lorebook.id)}
          onChoose={() => (choosingId = lorebook.id)}
          onRemove={() => onRemoveLorebook(lorebook.id)}
        />
      {/each}
    </div>

    <!-- Summary Card -->
    {#if importedLorebooks.length > 1 && importSummary}
      <Card.Root class="bg-primary/5 border-primary/10 shadow-none">
        <Card.Content
          class="flex flex-col items-start justify-between gap-4 p-4 sm:flex-row sm:items-center"
        >
          <div>
            <p class="text-foreground font-medium">Total Imported Content</p>
            <p class="text-muted-foreground text-xs">
              {importSummary.total} entries across {importedLorebooks.length} lorebooks
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            {#each Object.entries(importSummary.byType) as [type, count] (type)}
              {#if count > 0}
                <Badge variant="secondary" class="bg-background/80">
                  {type}: {count}
                </Badge>
              {/if}
            {/each}
          </div>
        </Card.Content>
      </Card.Root>
    {/if}
  </div>
{/if}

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
