import { story } from '#lib/stores/story.svelte.ts'
import { ui } from '#lib/stores/ui.svelte.ts'
import type { BranchScope } from '#lib/utils/branchScope.ts'

/**
 * Sets entries the import replaced to Disabled, unless another story or branch is open by now.
 * Reports its own failure, since the import itself has already succeeded.
 */
export async function disableStoryCopies(ids: string[], scope: BranchScope): Promise<void> {
  try {
    for (const id of ids) {
      const open = story.currentScope
      if (open?.storyId !== scope.storyId || open.branchId !== scope.branchId) return
      const entry = story.lorebookEntries.find((e) => e.id === id)
      if (!entry) continue
      await story.updateLorebookEntry(id, { injection: { ...entry.injection, mode: 'never' } })
    }
  } catch (error) {
    console.error('[LorebookImport] Failed to disable the replaced entries:', error)
    ui.showToast(
      "The entries were imported, but the story's copies could not be set to Disabled.",
      'warning',
      8000,
    )
  }
}
