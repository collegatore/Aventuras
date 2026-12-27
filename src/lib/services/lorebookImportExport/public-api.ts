/**
 * Public API for lorebook import/export service
 */

// Types
export type {
  ImportedEntry,
  LorebookImportResult,
  ExportFormat,
  ImportProgress,
  ImportOptions,
  ImportResult,
  LorebookExportOptions,
} from './types'

// Classification
export { classifyEntries } from './classify/classify'

// Import operations
export { parse } from './import/parse'
export { convertToEntries, entryToVaultEntry, vaultEntryToImported } from './import/convert'
export { previewLorebook, groupEntriesByType, getImportSummary } from './import/preview'
export { extractEmbeddedLorebook } from './import/embedded'
export { importEntries } from './import/orchestrator'

// Choosing entries
export * from './selection'
export * from './compare'

// Export operations
export { exportLorebook } from './export/write'
export { getFormatInfo } from './export/metadata'

// Vault export operations
export { exportVaultLorebook, exportVaultCharacter, exportVaultScenario } from './export/vault'
