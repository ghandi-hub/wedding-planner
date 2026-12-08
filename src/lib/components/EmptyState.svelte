<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';

	let {
		icon = 'inbox',
		title,
		message,
		actionLabel,
		actionHref,
		onaction,
		secondaryLabel,
		secondaryHref
	}: {
		icon?: string;
		title: string;
		message?: string;
		actionLabel?: string;
		actionHref?: string;
		onaction?: () => void;
		secondaryLabel?: string;
		secondaryHref?: string;
	} = $props();
</script>

<div class="flex flex-col items-center gap-gutter-sm px-gutter-lg py-gutter-xl text-center">
	<span
		class="w-12 h-12 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center"
	>
		<Icon symbol={icon} size={24} />
	</span>
	<div class="flex flex-col gap-1 max-w-sm">
		<p class="font-title text-title-md text-on-surface">{title}</p>
		{#if message}
			<p class="font-body text-body-sm text-on-surface-variant text-pretty">{message}</p>
		{/if}
	</div>
	{#if actionLabel}
		<div class="flex flex-wrap items-center justify-center gap-gutter-sm pt-gutter-xs">
			{#if actionHref}
				<a class="btn-primary" href={actionHref}>
					<Icon symbol="add" size={18} /><span>{actionLabel}</span>
				</a>
			{:else}
				<button type="button" class="btn-primary" onclick={onaction}>
					<Icon symbol="add" size={18} /><span>{actionLabel}</span>
				</button>
			{/if}
			{#if secondaryLabel && secondaryHref}
				<a class="btn-outline" href={secondaryHref}>{secondaryLabel}</a>
			{/if}
		</div>
	{/if}
</div>
