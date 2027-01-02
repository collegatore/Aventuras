<script lang="ts">
  import { ui } from '#lib/stores/ui.svelte.ts'
  import { story } from '#lib/stores/story.svelte.ts'
  import type { Entry, VaultLorebook } from '#lib/types/index.ts'
  import { LorebookImportExport } from '#lib/services/lorebookImportExport/index.ts'
  import UniversalVaultBrowser from '#lib/components/vault/UniversalVaultBrowser.svelte'
  import * as ResponsiveModal from '#lib/components/ui/responsive-modal/index.ts'
  import { Button } from '#lib/components/ui/button/index.ts'
  import { Archive } from '@lucide/svelte'
  import LorebookEntryPicker, { type PickedEntries } from './LorebookEntryPicker.svelte'
  import { disableStoryCopies } from './storyCopies.ts'

  interface Props {
    open: boolean
    onClose: () => void
  }

  let { open, onClose }: Props = $props()

  let importing = $state(false)
  /** The lorebook being chosen from, with the story's entries as they were when it was clicked. */
  let picking = $state.raw<{
    lorebook: VaultLorebook
    entries: LorebookImportExport.ImportedEntry[]
    storyEntries: Entry[]
    places: LorebookImportExport.EntryPlace[]
  } | null>(null)

  function handleSelectLorebook(lorebook: VaultLorebook) {
    if (!story.currentStory || importing) return
    const entries = lorebook.entries.map(LorebookImportExport.vaultEntryToImported)
    const storyEntries = story.lorebookEntries
    picking = {
      lorebook,
      entries,
      storyEntries,
      places: LorebookImportExport.storyImportPlaces(
        { id: lorebook.id, name: lorebook.name, entries },
        storyEntries,
      ),
    }
  }

  async function handleImport(picked: PickedEntries) {
    const scope = story.currentScope
    if (!picking || !scope || importing) return
    const { lorebook, entries, storyEntries } = picking
    importing = true
    try {
      const chosen = LorebookImportExport.chosenEntries(
        entries,
        picked.selections[lorebook.id],
        picked.modes[lorebook.id],
      )
      const count = await story.addLorebookEntries(
        LorebookImportExport.convertToEntries(chosen, 'import'),
      )
      ui.showToast(
        `Imported ${count} entr${count === 1 ? 'y' : 'ies'} from "${lorebook.name}"`,
        'info',
      )
      picking = null
      onClose()
      await disableStoryCopies(
        picked.storyCopies.map((i) => storyEntries[i].id),
        scope,
      )
    } catch (error) {
      ui.showToast(error instanceof Error ? error.message : 'Failed to import lorebook', 'error')
    } finally {
      importing = false
    }
  }

  function handleNavigateToVault() {
    onClose()
    ui.setActivePanel('vault')
  }
</script>

<ResponsiveModal.Root {open} onOpenChange={(v) => !v && onClose()}>
  <ResponsiveModal.Content class="flex max-h-[90vh] max-w-lg flex-col gap-0 p-0">
    <ResponsiveModal.Header class="border-b px-6 py-4">
      <div class="flex items-center gap-2">
        <Archive class="text-primary h-5 w-5" />
        <ResponsiveModal.Title>Import from Vault</ResponsiveModal.Title>
      </div>
      <ResponsiveModal.Description>
        Select a lorebook from your vault to add its entries to this story.
      </ResponsiveModal.Description>
    </ResponsiveModal.Header>

    <div class="flex-1 overflow-y-auto px-6 py-4">
      <UniversalVaultBrowser
        type="lorebook"
        onSelect={handleSelectLorebook}
        onNavigateToVault={handleNavigateToVault}
      />
    </div>

    <ResponsiveModal.Footer class="border-t px-6 py-3">
      <Button variant="outline" onclick={onClose}>Cancel</Button>
    </ResponsiveModal.Footer>
  </ResponsiveModal.Content>

  <!-- Inside the root, so it can hold the list's variant. -->
  {#if picking}
    <LorebookEntryPicker
      mode="story"
      placeId={picking.lorebook.id}
      entries={picking.entries}
      places={picking.places}
      busy={importing}
      onConfirm={(picked) => void handleImport(picked)}
      onCancel={() => (picking = null)}
    />
  {/if}
</ResponsiveModal.Root>
