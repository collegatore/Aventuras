<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { AlertTriangle, ChevronLeft, ChevronRight, Loader2 } from '@lucide/svelte'
  import ActionModal from '#lib/components/shared/ActionModal.svelte'
  import { Button } from '#lib/components/ui/button/index.ts'
  import ListShowingNotice from '#lib/components/shared/ListShowingNotice.svelte'
  import ListTools from '#lib/components/shared/ListTools.svelte'
  import { cn } from '#lib/utils/cn.ts'
  import SyncDialog from './SyncDialog.svelte'
  import type { ExportTracking } from '#lib/services/export.ts'
  import type { PackBindingResolution } from '#lib/services/import/index.ts'
  import type { HeldOrder } from '#lib/services/sync/index.ts'
  import {
    DEFAULT_LIST_PREFS,
    NEEDS_ACTION,
    STATUS_ORDER,
    applyCopy,
    applyItem,
    applyStory,
    buildRows,
    confirmSends,
    countByStatus,
    fetchListing,
    formatAgo,
    holdOrder,
    newRowKeys,
    listLocalItems,
    loadListPrefs,
    pullEnvelope,
    saveListPrefs,
    sendItem,
    settleVector,
    storiesUsingPack,
    storySyncRecord,
    viewRows,
  } from '#lib/services/sync/index.ts'
  import { SYNC_SECTIONS } from '#lib/types/sync.ts'
  import type {
    SyncConnectionData,
    SyncEnvelope,
    SyncListPrefs,
    SyncPeer,
    SyncRow,
    SyncSection,
    SyncSort,
    SyncStatus,
  } from '#lib/types/sync.ts'

  interface Props {
    connection: SyncConnectionData
    self: SyncPeer
    tracking: () => ExportTracking
    /** Settles a story's pack before anything is replaced. Null if the user backed out. */
    resolvePack: (storyJson: string) => Promise<PackBindingResolution | null | { error: string }>
    /** Reloads whatever in-memory list holds this section's items. */
    onApplied: (section: SyncSection) => Promise<void>
    /** Fatal for the connection, as opposed to one item's transfer. */
    onDisconnect: (message: string) => void
  }

  let { connection, self, tracking, resolvePack, onApplied, onDisconnect }: Props = $props()

  const SECTION_LABELS: Record<SyncSection, string> = {
    stories: 'Stories',
    characters: 'Characters',
    lorebooks: 'Lorebooks',
    scenarios: 'Scenarios',
    packs: 'Prompt packs',
  }

  const DIALOG_BUTTON = 'w-full sm:w-auto sm:min-w-34'
  const UNSETTLED =
    'Received, but the remote device changed it meanwhile, so it may still show as out of sync.'

  const SORTS: { value: SyncSort; label: string; hint: string }[] = [
    { value: 'status', label: 'Status', hint: 'Newer on either device first, in sync last' },
    { value: 'name', label: 'Name', hint: 'A to Z' },
    {
      value: 'lastSynced',
      label: 'Last synced',
      hint: 'With the remote device; never synced last',
    },
    { value: 'lastChanged', label: 'Last changed', hint: 'Newest change on either device' },
  ]

  let peer = $state<SyncPeer | null>(null)
  let rowsBySection = $state<Partial<Record<SyncSection, SyncRow[]>>>({})
  let section = $state<SyncSection | null>(null)
  let search = $state('')
  let prefs = $state<Partial<Record<SyncSection, SyncListPrefs>>>({})
  let openRow = $state<SyncRow | null>(null)
  let packConfirm = $state<{ row: SyncRow; stories: number } | null>(null)
  /** What the pack question shows, kept through its close transition. */
  let packAsked = $state<{ row: SyncRow; stories: number } | null>(null)
  let busy = $state<string | null>(null)
  let notice = $state<string | null>(null)
  let error = $state<string | null>(null)
  /** The list as it stood before the latest transfer, kept until the user reorders or leaves it. */
  let held = $state.raw<HeldOrder | null>(null)

  const currentPrefs = $derived(
    section ? (prefs[section] ?? DEFAULT_LIST_PREFS) : DEFAULT_LIST_PREFS,
  )
  const currentRows = $derived(section ? (rowsBySection[section] ?? []) : [])
  const view = $derived.by(() => {
    const fresh = viewRows(currentRows, search, currentPrefs)
    return held ? holdOrder(fresh, currentRows, held) : fresh
  })
  const counts = $derived(countByStatus(currentRows))

  function statusLabel(status: SyncStatus): string {
    switch (status) {
      case 'changedOnBoth':
        return 'Changed on both'
      case 'sameName':
        return 'Same name'
      case 'newerThere':
        return 'Newer on remote device'
      case 'newerHere':
        return 'Newer on this device'
      case 'onlyThere':
        return 'Only on remote device'
      case 'onlyHere':
        return 'Only on this device'
      case 'inSync':
        return 'In sync'
    }
  }

  // An item on both devices with one side newer: one tap syncs it, either way.
  const STRAIGHT_SYNC_BADGE = 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
  const STRAIGHT_SYNC_BUTTON =
    '[--feature:var(--color-emerald-700)] dark:[--feature:var(--color-emerald-400)]'
  const isStraightSync = (status: SyncStatus) => status === 'newerThere' || status === 'newerHere'

  const STATUS_CLASSES: Record<SyncStatus, string> = {
    changedOnBoth: 'bg-rose-500/15 text-rose-600 dark:text-rose-300',
    sameName: 'bg-rose-500/15 text-rose-600 dark:text-rose-300',
    newerThere: STRAIGHT_SYNC_BADGE,
    newerHere: STRAIGHT_SYNC_BADGE,
    onlyThere: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    onlyHere: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
    inSync: 'bg-muted text-muted-foreground',
  }

  const ACTION_LABELS = { send: 'Send', get: 'Get', resolve: 'Resolve', choose: 'Choose' }

  function syncedLabel(row: SyncRow): string {
    return row.lastSyncedAt ? `synced ${formatAgo(row.lastSyncedAt)}` : 'never synced'
  }

  /** Each listing is read as the rows are built, so a slow section cannot show stale local data. */
  async function loadSection(name: SyncSection): Promise<void> {
    const listing = await fetchListing(connection, self, name)
    await confirmSends(name, listing.items, listing.device)
    const local = await listLocalItems(name)
    peer = listing.device
    rowsBySection[name] = buildRows(name, local, listing.items, listing.device.deviceId)
  }

  onMount(() => {
    void untrack(async () => {
      // Preferences are a convenience; the sections load without them.
      prefs = await loadListPrefs().catch(() => ({}))
      try {
        await Promise.all(SYNC_SECTIONS.map(loadSection))
      } catch (e) {
        onDisconnect(e instanceof Error ? e.message : 'Connection failed')
      }
    })
  })

  function sectionCounts(name: SyncSection) {
    const rows = rowsBySection[name]
    if (!rows) return null
    const c = countByStatus(rows)
    return {
      total: rows.length,
      both: c.changedOnBoth,
      sameName: c.sameName,
      newer: c.newerHere + c.newerThere,
      onlyHere: c.onlyHere,
      onlyThere: c.onlyThere,
      inSync: c.inSync,
    }
  }

  function openSection(name: SyncSection) {
    section = name
    search = ''
    held = null
    void refresh(name)
  }

  async function refresh(name: SyncSection) {
    try {
      await loadSection(name)
    } catch (e) {
      error = e instanceof Error ? e.message : 'Could not refresh'
    }
  }

  function updatePrefs(change: Partial<SyncListPrefs>) {
    if (!section) return
    held = null
    prefs[section] = { ...currentPrefs, ...change }
    void saveListPrefs($state.snapshot(prefs))
  }

  /** Runs one transfer, then re-reads both devices so the row shows its real status. */
  async function transfer(row: SyncRow, work: (name: SyncSection) => Promise<string | void>) {
    if (!section || busy) return
    const name = section
    busy = row.key
    const before = view.rows
    held = { rows: before, after: row.key, created: [] }
    error = null
    notice = null
    openRow = null
    packConfirm = null
    try {
      const message = await work(name)
      await onApplied(name)
      await loadSection(name)
      if (held) held = { ...held, created: newRowKeys(before, rowsBySection[name] ?? []) }
      if (message) notice = message
    } catch (e) {
      error = e instanceof Error ? e.message : 'Transfer failed'
    } finally {
      busy = null
    }
  }

  function send(row: SyncRow) {
    const local = row.local
    if (!local) return
    // A same-name item with no identity takes the remote one's, so the send replaces it there.
    const pairWith = row.status === 'sameName' && !local.syncId ? row.remote?.syncId : undefined
    const syncId = local.syncId ?? pairWith
    const theirs = syncId && row.remote?.syncId === syncId ? row.remote.vector : null
    return transfer(row, async (name) => {
      const { outcome } = await sendItem(
        connection,
        self,
        name,
        local.localId,
        tracking(),
        theirs,
        pairWith ?? undefined,
      )
      if (outcome === 'declined') return 'The remote device declined it.'
      if (outcome === 'waiting') {
        return 'No answer yet. Once the remote device accepts it, reopen this section to see it.'
      }
    })
  }

  async function fetchFor(row: SyncRow, name: SyncSection) {
    if (!row.remote) throw new Error('That item is not on the other device')
    return pullEnvelope(connection, self, name, row.remote.localId)
  }

  /** A story's pack, or a reason to stop. A cancel is not an error: nothing has changed. */
  async function packFor(envelope: SyncEnvelope): Promise<PackBindingResolution | null> {
    const binding = await resolvePack(envelope.document)
    if (binding && 'error' in binding) throw new Error(binding.error)
    return binding
  }

  async function get(row: SyncRow) {
    if (section === 'packs' && row.local) {
      let stories: number
      try {
        stories = await storiesUsingPack(row.local.localId)
      } catch (e) {
        error = e instanceof Error ? e.message : 'Could not check which stories use this pack'
        return
      }
      if (stories > 0 && packConfirm?.row !== row) {
        openRow = null
        packConfirm = { row, stories }
        packAsked = packConfirm
        return
      }
    }
    return transfer(row, async (name) => {
      if (!peer) return
      const envelope = await fetchFor(row, name)
      const existingId = row.local?.localId ?? null

      if (name === 'stories') {
        const binding = await packFor(envelope)
        if (!binding) return
        const previous = existingId ? await storySyncRecord(existingId) : null
        const result = await applyStory(envelope, peer, existingId, binding, previous)
        if (!result.success) throw new Error(result.error ?? 'Import failed')
        if (result.vector && !(await settleVector(connection, self, envelope, result.vector))) {
          return UNSETTLED
        }
        return
      }

      const result = await applyItem(envelope, peer, existingId)
      if (!(await settleVector(connection, self, envelope, result.vector))) return UNSETTLED
      if (result.renamedTo) return `Received as "${result.renamedTo}": that name was taken.`
    })
  }

  function keepBoth(row: SyncRow) {
    return transfer(row, async (name) => {
      if (!peer) return
      const envelope = await fetchFor(row, name)
      const binding = name === 'stories' ? await packFor(envelope) : null
      if (name === 'stories' && !binding) return
      await applyCopy(envelope, peer, binding)
    })
  }

  function formatChanged(time: number | undefined): string {
    return time ? formatAgo(time) : '-'
  }
</script>

{#if error}
  <div
    class="bg-destructive/15 text-destructive mb-3 flex items-center gap-2 rounded-lg p-3 text-sm"
  >
    <AlertTriangle class="size-4 shrink-0" />
    {error}
  </div>
{/if}
{#if notice}
  <div class="bg-muted text-muted-foreground mb-3 rounded-lg p-3 text-sm">{notice}</div>
{/if}

{#if !section}
  <p class="text-muted-foreground mb-3 text-sm break-words">
    Connected to {peer?.name ?? 'remote device'}
  </p>
  <div class="flex flex-col gap-2">
    {#each SYNC_SECTIONS as name, i (i)}
      {@const summary = sectionCounts(name)}
      <button
        class="bg-card hover:bg-muted/50 flex min-h-16 w-full items-center gap-3 rounded-lg border p-3 text-left"
        onclick={() => openSection(name)}
      >
        <span class="flex min-w-0 flex-1 flex-col gap-1">
          <span class="font-medium">{SECTION_LABELS[name]}</span>
          {#if !summary}
            <span class="text-muted-foreground text-xs">Loading...</span>
          {:else if summary.inSync === summary.total}
            <span class="text-muted-foreground text-xs">
              {summary.total === 0 ? 'Nothing to sync' : `All ${summary.total} in sync`}
            </span>
          {:else}
            <span class="flex flex-wrap gap-1">
              {#if summary.both}
                <span class="rounded-full px-2 py-0.5 text-xs {STATUS_CLASSES.changedOnBoth}">
                  {summary.both} changed on both
                </span>
              {/if}
              {#if summary.sameName}
                <span class="rounded-full px-2 py-0.5 text-xs {STATUS_CLASSES.sameName}">
                  {summary.sameName} same name
                </span>
              {/if}
              {#if summary.newer}
                <span class="rounded-full px-2 py-0.5 text-xs {STRAIGHT_SYNC_BADGE}">
                  {summary.newer} newer
                </span>
              {/if}
              {#if summary.onlyHere}
                <span class="rounded-full px-2 py-0.5 text-xs {STATUS_CLASSES.onlyHere}">
                  {summary.onlyHere} only here
                </span>
              {/if}
              {#if summary.onlyThere}
                <span class="rounded-full px-2 py-0.5 text-xs {STATUS_CLASSES.onlyThere}">
                  {summary.onlyThere} only on remote
                </span>
              {/if}
            </span>
          {/if}
        </span>
        <ChevronRight class="text-muted-foreground size-5 shrink-0" />
      </button>
    {/each}
  </div>
{:else}
  <div class="mb-3 flex items-center gap-1">
    <Button
      variant="ghost"
      size="icon"
      aria-label="Back to sections"
      onclick={() => (section = null)}
    >
      <ChevronLeft class="size-5" />
    </Button>
    <h3 class="font-semibold">{SECTION_LABELS[section]}</h3>
  </div>

  <div class="mb-2 space-y-2">
    <ListTools
      bind:search={
        () => search,
        (value) => {
          search = value
          held = null
        }
      }
      subject={SECTION_LABELS[section].toLowerCase()}
      filter={{
        mode: 'exclusive',
        presets: [
          { label: 'Needs action', values: [...NEEDS_ACTION] },
          { label: 'Everything', values: [...STATUS_ORDER] },
        ],
        options: STATUS_ORDER.map((status) => ({
          value: status,
          label: statusLabel(status),
          count: counts[status],
        })),
      }}
      bind:ticked={() => currentPrefs.statuses, (statuses) => updatePrefs({ statuses })}
      filterActive={currentPrefs.statuses.length !== STATUS_ORDER.length}
      sort={{ options: SORTS, reversible: true }}
      bind:sortBy={() => currentPrefs.sort, (sort) => updatePrefs({ sort })}
      bind:reversed={() => currentPrefs.reversed, (reversed) => updatePrefs({ reversed })}
      sortActive={currentPrefs.sort !== DEFAULT_LIST_PREFS.sort || currentPrefs.reversed}
    />
    {#if view.hidden > 0}
      <ListShowingNotice
        shown={view.rows.length}
        total={currentRows.length}
        onClear={() => updatePrefs({ statuses: [...STATUS_ORDER] })}
      />
    {/if}
  </div>

  <div class="divide-y">
    {#each view.rows as row (row.key)}
      <div class="flex min-h-16 items-center gap-2 py-2">
        <button class="min-w-0 flex-1 text-left" onclick={() => (openRow = row)}>
          <span class="block truncate font-medium">{row.name}</span>
          <span class="text-muted-foreground mt-1 flex items-center gap-2 text-xs">
            <span class="rounded-full px-2 py-0.5 whitespace-nowrap {STATUS_CLASSES[row.status]}">
              {statusLabel(row.status)}
            </span>
            <span class="truncate">{syncedLabel(row)}</span>
          </span>
        </button>
        {#if busy === row.key}
          <Loader2 class="text-primary mx-6 size-5 shrink-0 animate-spin" />
        {:else if row.action}
          <Button
            class={cn('min-w-20 shrink-0', isStraightSync(row.status) && STRAIGHT_SYNC_BUTTON)}
            size="sm"
            variant={isStraightSync(row.status) ? 'feature' : 'outline'}
            disabled={!!busy}
            onclick={() => {
              if (row.action === 'send') void send(row)
              else if (row.action === 'get') void get(row)
              else openRow = row
            }}
          >
            {ACTION_LABELS[row.action]}
          </Button>
        {/if}
      </div>
    {:else}
      <p class="text-muted-foreground py-6 text-center text-sm">Nothing here.</p>
    {/each}
  </div>
{/if}

<SyncDialog open={!!openRow} onClose={() => (openRow = null)} title={openRow?.name ?? ''}>
  {#if openRow}
    {@const row = openRow}
    <span class="inline-block rounded-full px-2 py-0.5 text-xs {STATUS_CLASSES[row.status]}">
      {statusLabel(row.status)}
    </span>

    {#if row.status === 'sameName'}
      <p class="text-muted-foreground text-sm">
        Both devices hold an item with this name, and they have never synced. Pick which to keep, or
        keep both.
      </p>
    {:else if row.status === 'changedOnBoth'}
      <p class="text-muted-foreground text-sm">
        Edited on this device and on the remote device since they last synced. Pick which version to
        keep.
      </p>
    {/if}

    <dl class="divide-y text-sm">
      <div class="flex min-h-10 items-center justify-between gap-3">
        <dt class="text-muted-foreground">Changed on this device</dt>
        <dd>{formatChanged(row.local?.updatedAt)}</dd>
      </div>
      <div class="flex min-h-10 items-center justify-between gap-3">
        <dt class="text-muted-foreground">Changed on remote device</dt>
        <dd>{formatChanged(row.remote?.updatedAt)}</dd>
      </div>
      <div class="flex min-h-10 items-center justify-between gap-3">
        <dt class="text-muted-foreground">Last synced</dt>
        <dd>{row.lastSyncedAt ? formatAgo(row.lastSyncedAt) : 'Never'}</dd>
      </div>
    </dl>

    <div class="flex flex-col gap-2">
      {#if row.action === 'resolve' || row.action === 'choose'}
        <Button variant="outline" class="h-auto flex-col py-2" onclick={() => send(row)}>
          Send to replace
          <span class="text-xs font-normal break-words whitespace-normal opacity-80">
            Replaces the remote device's version
          </span>
        </Button>
        <Button variant="outline" class="h-auto flex-col py-2" onclick={() => get(row)}>
          Get and replace
          <span class="text-xs font-normal break-words whitespace-normal opacity-80">
            Replaces this device's version
          </span>
        </Button>
        <Button variant="outline" class="h-auto flex-col py-2" onclick={() => keepBoth(row)}>
          Get as a copy
          <span class="text-xs font-normal break-words whitespace-normal opacity-80">
            Keeps both versions <strong class="font-semibold">on this device</strong>
          </span>
        </Button>
      {:else}
        {#if row.action === 'send'}
          <Button onclick={() => send(row)}>Send</Button>
        {:else if row.action === 'get'}
          <Button onclick={() => get(row)}>Get</Button>
        {/if}
        {#if row.local && row.remote}
          {#if row.action !== 'get'}
            <Button variant="outline" onclick={() => get(row)}>Get anyway</Button>
          {/if}
          {#if row.action !== 'send'}
            <Button variant="outline" onclick={() => send(row)}>Send anyway</Button>
          {/if}
        {/if}
      {/if}
    </div>
  {/if}
  {#snippet footer()}
    <Button variant="outline" class={DIALOG_BUTTON} onclick={() => (openRow = null)}>Cancel</Button>
  {/snippet}
</SyncDialog>

<ActionModal
  open={!!packConfirm}
  onCancel={() => (packConfirm = null)}
  onClosed={() => (packAsked = null)}
  title="Replace this pack"
  action={{
    label: 'Replace',
    tone: 'overwrite',
    onConfirm: () => {
      if (packConfirm) void get(packConfirm.row)
    },
  }}
>
  {#snippet description()}
    {#if packAsked}
      {packAsked.stories}
      {packAsked.stories === 1 ? 'story uses' : 'stories use'} "{packAsked.row.name}" on this device
      and will narrate through the incoming version.
    {/if}
  {/snippet}
</ActionModal>
