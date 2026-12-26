<!-- Above a list while its filter hides rows, since the filter itself sits behind an icon. -->
<script lang="ts">
  import { Button } from '#lib/components/ui/button/index.ts'

  interface Props {
    shown: number
    total: number
    /** Absent while nothing is filtered, for a list that keeps the line so nothing moves. */
    onClear?: () => void
  }

  let { shown, total, onClear }: Props = $props()
</script>

<p class="text-muted-foreground text-sm">
  Showing {shown} of {total}
  {#if onClear}
    · <Button variant="link" class="h-auto p-0" onclick={onClear}>Clear filters</Button>
  {/if}
</p>
