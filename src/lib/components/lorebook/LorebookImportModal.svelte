<script lang="ts">
  import { ui } from '#lib/stores/ui.svelte.ts'
  import { story } from '#lib/stores/story.svelte.ts'
  import { LorebookImportExport } from '#lib/services/lorebookImportExport/index.ts'
  import { open } from '@tauri-apps/plugin-dialog'
  import { readTextFile } from '@tauri-apps/plugin-fs'
  import { Check, FileJson, Loader2, Download } from '@lucide/svelte'
  import type { Entry } from '#lib/types/index.ts'
  import ActionModal from '#lib/components/shared/ActionModal.svelte'
  import { Button } from '#lib/components/ui/button/index.ts'
  import { Progress } from '#lib/components/ui/progress/index.ts'
  import { Checkbox } from '#lib/components/ui/checkbox/index.ts'
  import { Label } from '#lib/components/ui/label/index.ts'
  import { cn } from '#lib/utils/cn.ts'
  import LorebookEntryPicker, { type PickedEntries } from './LorebookEntryPicker.svelte'
  import { disableStoryCopies } from './storyCopies.ts'

  let dragOver = $state(false)
  let parseResult = $state<LorebookImportExport.LorebookImportResult | null>(null)
  let useAIClassification = $state(true)
  let importing = $state(false)
  let importProgress = $state<LorebookImportExport.ImportProgress | null>(null)

  const previewCount = $derived(parseResult?.entries.length ?? 0)
  const isAventuraExport = $derived(parseResult?.metadata.format === 'aventura')
  // ADR(entries-from-aventuras-lorebooks), ADR(older-major-exchange): every other file imports whole.
  const canChoose = $derived(isAventuraExport && !parseResult?.metadata.olderMajor)

  const FILE_PLACE = 'file'
  /** The open picker's places, with the story's entries as they were when it opened. */
  let picking = $state.raw<{
    storyEntries: Entry[]
    places: LorebookImportExport.EntryPlace[]
  } | null>(null)

  function chooseEntries() {
    if (!parseResult) return
    const storyEntries = story.lorebookEntries
    picking = {
      storyEntries,
      places: LorebookImportExport.storyImportPlaces(
        {
          id: FILE_PLACE,
          name: parseResult.lorebook?.name || 'this file',
          entries: parseResult.entries,
        },
        storyEntries,
      ),
    }
  }

  // Type counts for preview
  const typeCounts = $derived.by(() => {
    if (!parseResult) return {}
    return parseResult.entries.reduce(
      (acc, e) => {
        acc[e.type] = (acc[e.type] || 0) + 1
        return acc
      },
      {} as Record<string, number>,
    )
  })

  // Progress percentage for UI
  const progressPercent = $derived(
    importProgress && importProgress.total > 0
      ? Math.round((importProgress.current / importProgress.total) * 100)
      : 0,
  )

  function handleDrop(e: DragEvent) {
    e.preventDefault()
    dragOver = false
    const file = e.dataTransfer?.files[0]
    if (file) {
      processFile(file)
    }
  }

  function handleDragOver(e: DragEvent) {
    e.preventDefault()
    dragOver = true
  }

  function handleDragLeave() {
    dragOver = false
  }

  async function processContent(text: string) {
    parseResult = null

    const result = LorebookImportExport.parse(text)

    if (!result.success) {
      ui.showToast(
        result.errors.length > 0 ? result.errors.join(', ') : 'Invalid lorebook file format',
        'error',
      )
      return
    }

    if (result.entries.length === 0) {
      ui.showToast('No valid entries found in this lorebook file', 'error')
      return
    }

    parseResult = result
    if (canChoose) chooseEntries()
  }

  async function processFile(file: File) {
    try {
      await processContent(await file.text())
    } catch (err) {
      ui.showToast(err instanceof Error ? err.message : 'Failed to read file', 'error')
    }
  }

  async function handleBrowse() {
    try {
      const filePath = await open({
        filters: [
          { name: 'Lorebook', extensions: ['json'] },
          { name: 'All Files', extensions: ['*'] },
        ],
      })

      if (!filePath || typeof filePath !== 'string') {
        return
      }

      await processContent(await readTextFile(filePath))
    } catch (err) {
      ui.showToast(err instanceof Error ? err.message : 'Failed to open file', 'error')
    }
  }

  async function handleChosen(picked: PickedEntries) {
    if (!parseResult || !picking) return
    const { storyEntries } = picking
    await importResult(
      {
        ...parseResult,
        entries: LorebookImportExport.chosenEntries(
          parseResult.entries,
          picked.selections[FILE_PLACE],
          picked.modes[FILE_PLACE],
        ),
      },
      picked.storyCopies.map((i) => storyEntries[i].id),
    )
  }

  async function importResult(
    chosen: LorebookImportExport.LorebookImportResult,
    storyCopyIds: string[] = [],
  ) {
    const scope = story.currentScope
    if (!story.currentStory || !scope || importing) return

    const aventura = isAventuraExport
    importing = true
    importProgress = null

    try {
      const result = await LorebookImportExport.importEntries(chosen, {
        scope,
        useAIClassification,
        storyMode: story.currentStory.mode ?? 'adventure',
        onProgress: (progress) => {
          importProgress = progress
        },
      })

      if (result.success) {
        await story.appendImportedLorebookEntries(result.entries, scope)

        ui.showToast(`Successfully imported ${result.entriesImported} entries`, 'info')
        if (aventura) {
          for (const warning of result.warnings) ui.showToast(warning, 'warning', 8000)
        }
        ui.closeLorebookImport()
        if (storyCopyIds.length > 0) {
          if (result.errors.length === 0) await disableStoryCopies(storyCopyIds, scope)
          else {
            ui.showToast(
              "Some entries could not be saved, so the story's copies were not set to Disabled.",
              'warning',
              8000,
            )
          }
        }
      } else {
        const errorMsg = result.errors.length > 0 ? result.errors.join(', ') : 'Import failed'
        ui.showToast(errorMsg, 'error')
      }
    } catch (err) {
      ui.showToast(err instanceof Error ? err.message : 'Import failed', 'error')
    } finally {
      importing = false
      importProgress = null
    }
  }

  function close() {
    ui.closeLorebookImport()
  }
</script>

<ActionModal
  open={true}
  size="lg"
  title="Import a lorebook"
  description="Add entries from a JSON or Aventuras file to this story."
  action={canChoose
    ? { label: 'Choose entries', onConfirm: chooseEntries }
    : {
        label: previewCount > 0 ? `Import ${previewCount} entries` : 'Import',
        icon: Download,
        disabled: !parseResult,
        onConfirm: () => {
          if (parseResult) void importResult(parseResult)
        },
      }}
  onCancel={close}
  busy={importing}
  dirty={!!parseResult}
  discardQuestion={{
    title: 'Cancel this import?',
    description: 'Nothing will be imported, and the file will have to be read again.',
  }}
>
  {#if !parseResult}
    <!-- File upload area -->
    <div
      class={cn(
        'cursor-pointer rounded-lg border-2 border-dashed p-8 text-center transition-colors',
        dragOver ? 'border-primary bg-primary/10' : 'border-muted hover:border-muted-foreground/50',
      )}
      ondrop={handleDrop}
      ondragover={handleDragOver}
      ondragleave={handleDragLeave}
      role="button"
      tabindex="0"
      onclick={handleBrowse}
      onkeydown={(e) => e.key === 'Enter' && handleBrowse()}
    >
      <FileJson class="text-muted-foreground mx-auto mb-3 h-12 w-12" />
      <p class="text-foreground mb-1">Drop a lorebook file here</p>
      <p class="text-muted-foreground text-sm">or click to browse</p>
    </div>

    <p class="text-muted-foreground text-center text-xs">
      Supports Aventuras lorebook exports and SillyTavern lorebooks (.json)
    </p>
  {:else}
    <!-- Preview -->
    <div class="bg-muted/50 rounded-lg border p-4">
      <div class="mb-3 flex items-center gap-2">
        <Check class="h-5 w-5 text-green-500" />
        <span class="text-foreground font-medium">Found {previewCount} entries</span>
      </div>

      <!-- Entry type breakdown -->
      <div class="text-muted-foreground space-y-1 text-sm">
        {#each Object.entries(typeCounts) as [type, count], i (i)}
          <div class="flex items-center justify-between">
            <span class="capitalize">{type}</span>
            <span>{count}</span>
          </div>
        {/each}
      </div>
    </div>

    {#if isAventuraExport}
      <div class="bg-muted/30 rounded-lg border p-3">
        <p class="text-foreground text-sm font-medium">
          Aventuras export{parseResult.lorebook?.name ? `: ${parseResult.lorebook.name}` : ''}
        </p>
        <p class="text-muted-foreground text-xs">
          Entries are imported exactly as saved, with their own types and fields. No AI is involved.
        </p>
        {#if parseResult.metadata.olderMajor}
          <p class="mt-2 text-xs text-amber-700 dark:text-amber-500">
            This file was written in an older Aventuras format. Import it into the Vault and review
            it there before using it in a story.
          </p>
        {/if}
      </div>
    {:else}
      <!-- AI Classification toggle -->
      <div class="flex items-start space-x-2 rounded-lg border p-3">
        <Checkbox id="ai-classification" bind:checked={useAIClassification} class="mt-1" />
        <div class="grid gap-1.5 leading-none">
          <Label
            for="ai-classification"
            class="text-sm leading-none font-medium peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
          >
            AI-powered classification
          </Label>
          <p class="text-muted-foreground text-xs">
            Use AI to better categorize entry types based on their content
          </p>
        </div>
      </div>
    {/if}

    {#if importing && importProgress}
      <div class="bg-muted/30 space-y-2 rounded-lg border p-3">
        <div class="flex items-center gap-2">
          <Loader2 class="text-primary h-4 w-4 animate-spin" />
          <span class="text-foreground text-sm">{importProgress.message}</span>
        </div>
        <Progress value={progressPercent} class="h-2" />
      </div>
    {/if}

    <Button
      variant="link"
      class="h-auto p-0 text-xs"
      disabled={importing}
      onclick={() => (parseResult = null)}
    >
      Choose a different file
    </Button>
  {/if}
</ActionModal>

{#if picking && parseResult}
  <LorebookEntryPicker
    mode="story"
    placeId={FILE_PLACE}
    entries={parseResult.entries}
    places={picking.places}
    busy={importing}
    onConfirm={(picked) => void handleChosen(picked)}
    onCancel={() => (picking = null)}
  />
{/if}
