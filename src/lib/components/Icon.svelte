<script lang="ts">
	let { symbol, size = 20, label }: { symbol: string; size?: number; label?: string } = $props();
</script>

<span
	class="material-symbols-outlined"
	aria-hidden={label ? undefined : 'true'}
	role={label ? 'img' : undefined}
	aria-label={label}
	style={`font-size:${size}px`}>{symbol}</span
>
{#if label}<span class="sr-only">{label}</span>{/if}
