import type { RetrievalSnapshot } from '#lib/services/ai/retrieval/retrievalSnapshot.ts'
import { RETAINED_TURNS } from '#lib/services/activity/index.ts'
import type { StyleReviewUsed } from '#lib/types/index.ts'

/** The prompt blocks as the narrator got them; null for one it did not get. */
export interface InjectedTexts {
  worldState: string | null
  lorebook: string | null
  memory: string | null
}

export interface ContextRetrieval {
  /** Null when nothing was retrieved. */
  snapshot: RetrievalSnapshot | null
  texts: InjectedTexts
}

/** What one turn of this session gave its narrator. */
export interface ContextRecord {
  narrationId: string
  styleReviewUsed: StyleReviewUsed
  /** Null until the turn's retrieval has finished. */
  retrieval: ContextRetrieval | null
}

/** Adds a pending record. The list is oldest first; the oldest go beyond `bound`. */
export function addContextRecord(
  records: readonly ContextRecord[],
  narrationId: string,
  styleReviewUsed: StyleReviewUsed,
  bound: number = RETAINED_TURNS,
): ContextRecord[] {
  return [...records, { narrationId, styleReviewUsed, retrieval: null }].slice(-bound)
}

export function completeContextRecord(
  records: readonly ContextRecord[],
  narrationId: string,
  retrieval: ContextRetrieval,
): ContextRecord[] {
  return records.map((record) =>
    record.narrationId === narrationId ? { ...record, retrieval } : record,
  )
}

export function dropContextRecord(
  records: readonly ContextRecord[],
  narrationId: string,
): ContextRecord[] {
  return records.filter((record) => record.narrationId !== narrationId)
}
