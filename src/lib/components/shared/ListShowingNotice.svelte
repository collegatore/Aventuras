<!-- Above a list while its filter hides rows, since the filter itself sits behind an icon. -->
<script lang="ts">
  import { Button } from '#lib/components/ui/button/index.ts'

  interface Props {
    shown: number
    total: number
    onClear: () => void
  }

  let { shown, total, onClear }: Props = $props()
</script>

<p class="text-muted-foreground text-sm">
  Showing {shown} of {total} ·
  <Button variant="link" class="h-auto p-0" onclick={onClear}>Clear filters</Button>
</p>
